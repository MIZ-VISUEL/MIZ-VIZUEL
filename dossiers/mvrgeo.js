// MIZ VISUEL — Dossiers · géométrie du MVR (modèles 3DS) · v1.5.0
// Lit les modèles 3D des structures et objets de scène du MVR et en tire leur emprise
// vue de dessus (XY) et vue de face (XZ), sous forme de contours simples.
'use strict';
const MVRGEO = (() => {
  // points d'un fichier .3ds (mm)
  function read3ds(buf) {
    const dv = new DataView(buf), pts = [];
    const walk = (off, end) => {
      while (off + 6 <= end) {
        const id = dv.getUint16(off, true), len = dv.getUint32(off + 2, true);
        if (len < 6 || off + len > end) break;
        if (id === 0x4D4D || id === 0x3D3D || id === 0x4100) walk(off + 6, off + len);
        else if (id === 0x4000) { let p = off + 6; while (p < off + len && dv.getUint8(p) !== 0) p++; walk(p + 1, off + len); }
        else if (id === 0x4110) {
          const n = dv.getUint16(off + 6, true);
          for (let i = 0; i < n; i++) { const o = off + 8 + i * 12; if (o + 12 > end) break; pts.push([dv.getFloat32(o, true), dv.getFloat32(o + 4, true), dv.getFloat32(o + 8, true)]); }
        }
        off += len;
      }
    };
    walk(0, buf.byteLength);
    return pts;
  }
  // enveloppe convexe 2D (chaîne monotone)
  function hull(P) {
    if (P.length < 3) return P.slice();
    const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    up.pop(); lo.pop(); return lo.concat(up).map(([x, y]) => [Math.round(x), Math.round(y)]);
  }
  function mat(el) {
    const m = [...el.children].find(c => c.tagName === 'Matrix'); if (!m) return null;
    const n = (m.textContent.match(/-?[\d.]+(?:e-?\d+)?/gi) || []).map(Number);
    return n.length >= 12 ? [n.slice(0, 3), n.slice(3, 6), n.slice(6, 9), n.slice(9, 12)] : null;
  }
  const ap = (M, p) => [p[0] * M[0][0] + p[1] * M[1][0] + p[2] * M[2][0] + M[3][0], p[0] * M[0][1] + p[1] * M[1][1] + p[2] * M[2][1] + M[3][1], p[0] * M[0][2] + p[1] * M[1][2] + p[2] * M[2][2] + M[3][2]];
  // applique les matrices de el et de tous ses parents
  function toWorld(pts, el) {
    const chain = []; for (let e = el; e && e.tagName !== 'GeneralSceneDescription'; e = e.parentElement) { const M = mat(e); if (M) chain.push(M); }
    return pts.map(p => { let q = p; for (const M of chain) q = ap(M, q); return q; });
  }
  const sample = (pts, max = 6000) => { if (pts.length <= max) return pts; const s = Math.ceil(pts.length / max); return pts.filter((_, i) => i % s === 0); };

  // lit les objets du MVR : structures (Truss) et objets de scène (SceneObject)
  async function read(zip, doc, layerOf, onProgress) {
    const cache = new Map();
    const load = async name => {
      if (!name) return null; if (cache.has(name)) return cache.get(name);
      const f = zip.file(name) || zip.file(name + '.3ds'); let pts = null;
      if (f && /\.3ds$/i.test(f.name)) { try { pts = sample(read3ds(await f.async('arraybuffer')), 20000); } catch (_) { pts = null; } }
      cache.set(name, pts); return pts;
    };
    const symdefs = {};
    for (const s of doc.getElementsByTagName('Symdef')) symdefs[s.getAttribute('uuid')] = s;
    // points locaux d'une définition de symbole
    const symCache = new Map();
    async function symPts(uuid, depth = 0) {
      if (symCache.has(uuid)) return symCache.get(uuid);
      const s = symdefs[uuid]; if (!s || depth > 4) return [];
      let all = [];
      for (const g of s.getElementsByTagName('Geometry3D')) { const p = await load(g.getAttribute('fileName')); if (p) { const M = mat(g); all = all.concat(M ? p.map(q => ap(M, q)) : p); } }
      for (const sy of [...s.getElementsByTagName('Symbol')]) { const p = await symPts(sy.getAttribute('symdef'), depth + 1); const M = mat(sy); all = all.concat(M ? p.map(q => ap(M, q)) : p); }
      all = sample(all, 8000); symCache.set(uuid, all); return all;
    }
    async function objectPts(el) {
      const geos = [...el.children].find(c => c.tagName === 'Geometries'); if (!geos) return [];
      let all = [];
      for (const g of geos.children) {
        if (g.tagName === 'Geometry3D') { const p = await load(g.getAttribute('fileName')); if (p) all = all.concat(toWorld(p, g)); }
        else if (g.tagName === 'Symbol') { const p = await symPts(g.getAttribute('symdef')); all = all.concat(toWorld(p, g)); }
      }
      return all;
    }
    const symName = el => { const geos = [...el.children].find(c => c.tagName === 'Geometries'); const sy = geos && [...geos.children].find(c => c.tagName === 'Symbol'); const d = sy && symdefs[sy.getAttribute('symdef')]; return d ? d.getAttribute('name') || '' : ''; };
    const localLen = async el => { const geos = [...el.children].find(c => c.tagName === 'Geometries'); const sy = geos && [...geos.children].find(c => c.tagName === 'Symbol'); let p = sy ? await symPts(sy.getAttribute('symdef')) : [];
      if (!p.length && geos) { const g = [...geos.children].find(c => c.tagName === 'Geometry3D'); p = g ? (await load(g.getAttribute('fileName'))) || [] : []; }
      if (!p.length) return 0; const xs = p.map(q => q[0]), ys = p.map(q => q[1]); return Math.round(Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))); };

    const trusses = [], objects = [];
    const els = [...doc.getElementsByTagName('Truss'), ...doc.getElementsByTagName('SceneObject')];
    let k = 0;
    for (const el of els) {
      k++; if (onProgress && k % 100 === 0) { onProgress(k / els.length); await new Promise(r => setTimeout(r, 0)); }
      const pts = await objectPts(el); if (!pts.length) continue;
      const top = hull(pts.map(p => [p[0], p[1]])), face = hull(pts.map(p => [p[0], p[2]]));
      const zs = pts.map(p => p[2]);
      const item = { layer: layerOf(el), top, face, zmin: Math.round(Math.min(...zs)), zmax: Math.round(Math.max(...zs)) };
      if (el.tagName === 'Truss') { item.sym = symName(el); item.len = await localLen(el); trusses.push({ el, item }); }
      else objects.push(item);
    }
    return { trusses, objects };
  }
  return { read, hull, read3ds };
})();
