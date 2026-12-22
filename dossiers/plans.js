// MIZ VISUEL — Dossiers · plans automatiques (MVR + DXF) · v1.1.0
// Vue de dessus, vue de face et une page par pont, dessinées depuis les positions du MVR.
// Le DXF (salle, scène, structure, blocs de machines) sert de fond et donne la forme des machines.
'use strict';
const PLANS = (() => {
  const COLORS = ['#D98A1E', '#4FA3E0', '#E05A5A', '#5FBF84', '#B07CE0', '#E0C04F', '#3FC7C0', '#E07FB8', '#A0A6AD', '#8C6BE0', '#C98B5B', '#7FB3D5'];
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

  /* ---------- catégories et symboles ---------- */
  function category(type) {
    const t = String(type).toLowerCase();
    if (/(bar|batten|line|sceptron|pixyline|strip|tube|astera|led bar|sunstrip|ledbar)/.test(t)) return 'bar';
    if (/(blind|molefay|mole|patt|8 ?lite|4 ?lite|dwe)/.test(t)) return 'blinder';
    if (/(strobe|atomic|jdc|x4 ?bar|stormy)/.test(t)) return 'strobe';
    if (/(beam|sharpy|b-eye|beye|pointe|mythos|hybrid)/.test(t)) return 'beam';
    if (/(wash|aura|par|wave|spiider|wing|rush wash|led beam|zoom)/.test(t)) return 'wash';
    if (/(spot|profile|bmfl|viper|mac one|encore|t1|esprite|forte|diablo|mac|robin|ayrton)/.test(t)) return 'spot';
    if (/(haze|smoke|fog|fum)/.test(t)) return 'fx';
    return 'other';
  }
  const CAT_NAME = { spot: 'Spot / Profile', wash: 'Wash', beam: 'Beam', bar: 'Barre LED', blinder: 'Blinder', strobe: 'Strobe', fx: 'Effet', other: 'Autre' };

  // symbole simple, centré sur (x,y), taille s (px), angle a
  function symbol(c, cat, x, y, s, a, fill, stroke, bw) {
    c.save(); c.translate(x, y); c.rotate(-(a || 0));
    c.lineWidth = Math.max(1.5, s * .12); c.strokeStyle = stroke; c.fillStyle = fill;
    const r = s / 2;
    c.beginPath();
    switch (cat) {
      case 'spot': c.arc(0, 0, r, 0, Math.PI * 2); break;
      case 'wash': c.arc(0, 0, r, 0, Math.PI * 2); break;
      case 'beam': c.moveTo(0, -r); c.lineTo(r, 0); c.lineTo(0, r); c.lineTo(-r, 0); c.closePath(); break;
      case 'bar': c.rect(-r * 1.8, -r * .45, r * 3.6, r * .9); break;
      case 'blinder': c.rect(-r, -r * .8, r * 2, r * 1.6); break;
      case 'strobe': c.rect(-r * 1.3, -r * .6, r * 2.6, r * 1.2); break;
      case 'fx': c.moveTo(0, -r); c.lineTo(r, r); c.lineTo(-r, r); c.closePath(); break;
      default: c.moveTo(-r * .8, -r * .8); c.lineTo(r * .8, -r * .8); c.lineTo(r * .8, r * .8); c.lineTo(-r * .8, r * .8); c.closePath();
    }
    c.fill(); c.stroke();
    if (cat === 'wash') { c.beginPath(); c.arc(0, 0, r * .42, 0, Math.PI * 2); c.fillStyle = stroke; c.fill(); }
    if (cat === 'spot') { c.beginPath(); c.moveTo(-r * .6, 0); c.lineTo(r * .6, 0); c.moveTo(0, -r * .6); c.lineTo(0, r * .6); c.stroke(); }
    if (cat === 'blinder') { c.beginPath(); c.moveTo(0, -r * .8); c.lineTo(0, r * .8); c.moveTo(-r, 0); c.lineTo(r, 0); c.stroke(); }
    if (cat === 'strobe') { c.beginPath(); c.moveTo(-r * 1.3, -r * .6); c.lineTo(r * 1.3, r * .6); c.stroke(); }
    c.restore();
  }

  /* ---------- tri des calques ---------- */
  // on garde lumière, scène, structure, accroches, salle ; on enlève son, vidéo, mobilier, cotations, textes…
  const DROP = /(son|sound|audio|spk|speaker|enceinte|sub\b|line ?array|diff|video|vid[eé]o|projo ?video|camera|cam\b|mobilier|furniture|chaise|chair|table|deco|d[eé]cor ?vegetal|plante|cot(e|ation)|dim(ension)?|annot|text|txt|hach|hatch|defpoints|viewport|cartouche|title|titre|legende|legend|cadre|frame|logo|plomberie|cvc|hvac|incendie|secu|s[eé]curit|issue|evac|catering|bar\b|loge|wc|sanitaire|parking)/i;
  const KEEP = /(lum|light|lx|eclair|[eé]clair|fixture|proj|spot|wash|sc[eè]ne|stage|plateau|podium|praticable|riser|pont|truss|struct|accroch|rig|point|moteur|motor|hoist|palan|grid|gril|perche|salle|venue|mur|wall|contour|outline|batiment|building|plan|led|ecran ?led|frontlight|contre|face)/i;
  // conventions de calques type Vectorworks : L- lumière, T- structure, Z- bâti / accroches ; S- son, R- son, V- vidéo, A- régies, SFX- effets
  const PRE_KEEP = /^\s*(L|T|Z)\s*-|^\s*M-?LIGHT/i, PRE_DROP = /^\s*(S|R|V|A)\s*-|^\s*SFX|^\s*M-?SOUND|^\s*-\s*Cot|crash|mesure|booth/i;
  const keepLayer = name => { const n = String(name || '0'); if (/^defpoints$/i.test(n)) return false; if (PRE_KEEP.test(n)) return true; if (PRE_DROP.test(n)) return false; if (KEEP.test(n)) return true; return !DROP.test(n); };
  const dropLayer = name => !keepLayer(name);

  /* ---------- DXF ---------- */
  function parseDxf(text) {
    const P = window.DxfParser && (window.DxfParser.default || window.DxfParser);
    const d = new P().parseSync(text);
    const u = d.header && d.header.$INSUNITS;
    const k = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 }[u] || 0;
    const out = { blocks: {}, ents: [], scale: k, layers: {}, truncated: false };
    let budget = 600000; // limite de segments pour rester fluide
    const conv = (e, depth = 0) => {
      // segments en coordonnées DXF (unités du fichier)
      const segs = [];
      if (budget <= 0) { out.truncated = true; return segs; }
      const ok = v => v && Number.isFinite(v[0]) && Number.isFinite(v[1]);
      const push = pts => { for (let i = 1; i < pts.length; i++) if (ok(pts[i - 1]) && ok(pts[i])) { segs.push([pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]]); budget--; } };
      if (e.type === 'LINE' && e.vertices) push(e.vertices.map(v => [v.x, v.y]));
      else if ((e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') && e.vertices) {
        const pts = e.vertices.map(v => [v.x, v.y]); if (e.shape || e.closed) pts.push(pts[0]); push(pts);
      } else if (e.type === 'CIRCLE' && e.center) {
        const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24 * Math.PI * 2; pts.push([e.center.x + e.radius * Math.cos(t), e.center.y + e.radius * Math.sin(t)]); } push(pts);
      } else if (e.type === 'ARC' && e.center) {
        let a0 = e.startAngle, a1 = e.endAngle; if (a1 < a0) a1 += Math.PI * 2;
        const n = Math.max(4, Math.ceil((a1 - a0) / (Math.PI / 12))), pts = [];
        for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n; pts.push([e.center.x + e.radius * Math.cos(t), e.center.y + e.radius * Math.sin(t)]); } push(pts);
      } else if (e.type === 'INSERT' && depth < 4 && e.position) {
        const b = d.blocks && d.blocks[e.name]; if (!b || !b.entities) return segs;
        const sx = e.xScale || 1, sy = e.yScale || 1, r = (e.rotation || 0) * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
        const bx = b.position ? b.position.x : 0, by = b.position ? b.position.y : 0;
        for (const be of b.entities) for (const s of conv(be, depth + 1)) {
          const tf = (x, y) => { x = (x - bx) * sx; y = (y - by) * sy; return [x * cs - y * sn + e.position.x, x * sn + y * cs + e.position.y]; };
          const [a, b2] = [tf(s[0], s[1]), tf(s[2], s[3])]; segs.push([a[0], a[1], b2[0], b2[1]]); budget--;
        }
      }
      return segs;
    };
    for (const name in (d.blocks || {})) {
      const b = d.blocks[name]; if (!b.entities || name.startsWith('*')) continue;
      const bx = b.position ? b.position.x : 0, by = b.position ? b.position.y : 0, segs = [];
      for (const e of b.entities) for (const s of conv(e, 1)) segs.push([s[0] - bx, s[1] - by, s[2] - bx, s[3] - by]);
      if (segs.length) out.blocks[name] = segs;
    }
    for (const e of d.entities || []) {
      const ly = e.layer || '0';
      const segs = conv(e);
      if (segs.length) { out.ents.push({ block: e.type === 'INSERT' ? e.name : null, layer: ly, segs }); out.layers[ly] = (out.layers[ly] || 0) + 1; }
    }
    // unités : si inconnues, on devine (un plan de scène en mètres tient dans quelques dizaines d'unités)
    if (!out.scale) {
      let mx = 0; for (const e of out.ents) for (const s of e.segs) mx = Math.max(mx, Math.abs(s[0]), Math.abs(s[1]), Math.abs(s[2]), Math.abs(s[3]));
      out.scale = mx && mx < 500 ? 1000 : 1;
    }
    return out;
  }
  // lecture en flux (fichiers lourds, jusqu'à plusieurs centaines de Mo) : on ne garde que le dessin utile
  async function parseDxfStream(blob, onProgress) {
    const reader = blob.stream().getReader(), dec = new TextDecoder('utf-8');
    const blocks = {}, model = []; let units = 0, section = null, lastVar = null, wantSecName = false;
    let cur = null, inBlock = null, poly = null, readBytes = 0, lastTick = 0;
    const H = pts => hullPts(pts);
    const target = () => inBlock;
    function circle(cx, cy, r, a0, a1, n) { const pts = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return pts; }
    function addSegs(layer, segs, pts) {
      if (inBlock) { for (const s of segs) inBlock.segs.push(s); if (pts) for (const p of pts) inBlock.pts.push(p); return; }
      if (segs.length || (pts && pts.length)) model.push({ layer, segs, pts: pts || null });
    }
    const line = P => { const s = []; for (let i = 1; i < P.length; i++) s.push([P[i - 1][0], P[i - 1][1], P[i][0], P[i][1]]); return s; };
    function finish(e) {
      if (!e) return; const T = e.type, L = e.c8 || '0';
      if (section === 'HEADER') return;
      if (section === 'BLOCKS' && T === 'BLOCK') { inBlock = { name: e.c2 || '', bx: e.x[0] || 0, by: e.y[0] || 0, bz: e.z[0] || 0, segs: [], pts: [], ins: [], meshes: [] }; blocks[inBlock.name] = inBlock; return; }
      if (T === 'ENDBLK') { inBlock = null; return; }
      if (section !== 'ENTITIES' && section !== 'BLOCKS') return;
      switch (T) {
        case 'LINE': if (e.x.length && e.c11 !== undefined) addSegs(L, [[e.x[0], e.y[0], e.c11, e.c21]]); break;
        case 'LWPOLYLINE': { const P = e.x.map((x, i) => [x, e.y[i]]); if ((e.c70 & 1) && P.length) P.push(P[0]); addSegs(L, line(P)); break; }
        case 'CIRCLE': addSegs(L, line(circle(e.x[0], e.y[0], e.c40 || 0, 0, Math.PI * 2, 16))); break;
        case 'ARC': { let a0 = (e.c50 || 0) * Math.PI / 180, a1 = (e.c51 || 0) * Math.PI / 180; if (a1 < a0) a1 += Math.PI * 2; addSegs(L, line(circle(e.x[0], e.y[0], e.c40 || 0, a0, a1, 10))); break; }
        case '3DFACE': case 'SOLID': { const P = [[e.x[0], e.y[0]], [e.c11, e.c21], [e.c12, e.c22], [e.c13, e.c23]].filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1])); addSegs(L, [], P); break; }
        case 'INSERT': { const ins = { name: e.c2 || '', x: e.x[0] || 0, y: e.y[0] || 0, sx: e.c41 ?? 1, sy: e.c42 ?? 1, r: (e.c50 || 0) * Math.PI / 180, layer: L };
          if (inBlock) inBlock.ins.push(ins); else model.push({ layer: L, ins }); break; }
        case 'POLYLINE': poly = { layer: L, flags: e.c70 || 0, pts: [], v: [], f: [] }; break;
        case 'VERTEX': if (poly) { const f = e.c70 || 0; if ((f & 128) && !(f & 64)) { if (poly.flags & 64) poly.f.push([e.c71 || 0, e.c72 || 0, e.c73 || 0, e.c74 || 0]); break; } if (e.x.length) { poly.pts.push([e.x[0], e.y[0]]); poly.v.push(e.x[0], e.y[0], e.z[0] || 0); } } break;
        case 'SEQEND': if (poly) { if ((poly.flags & 64) && inBlock && poly.f.length) inBlock.meshes.push({ v: poly.v, f: poly.f }); if (poly.flags & (16 | 64)) addSegs(poly.layer, [], H(poly.pts)); else { const P = poly.pts; if ((poly.flags & 1) && P.length) P.push(P[0]); addSegs(poly.layer, line(P)); } poly = null; } break;
      }
    }
    let rest = '', code = null;
    const handle = (c, v) => {
      if (c === 0) {
        finish(cur); cur = null;
        if (v === 'SECTION') { wantSecName = true; return; }
        if (v === 'ENDSEC') { section = null; return; }
        cur = { type: v, x: [], y: [], z: [] }; return;
      }
      if (wantSecName && c === 2) { section = v; wantSecName = false; return; }
      if (section === 'HEADER') { if (c === 9) lastVar = v; else if (c === 70 && lastVar === '$INSUNITS') units = +v; return; }
      if (!cur) return;
      if (c === 10) cur.x.push(+v); else if (c === 20) cur.y.push(+v); else if (c === 30) cur.z.push(+v);
      else if (c >= 71 && c <= 74) cur['c' + c] = +v;
      else if (c === 8 || c === 2) cur['c' + c] = v;
      else if (c === 11 || c === 21 || c === 12 || c === 22 || c === 13 || c === 23 || c === 40 || c === 41 || c === 42 || c === 50 || c === 51 || c === 70) cur['c' + c] = +v;
    };
    for (;;) {
      const { value, done } = await reader.read();
      const txt = done ? dec.decode() : dec.decode(value, { stream: true });
      if (value) readBytes += value.byteLength;
      const lines = (rest + txt).split('\n'); rest = done ? '' : lines.pop();
      for (let i = 0; i < lines.length; i++) {
        const s = lines[i].trim();
        if (code === null) { code = parseInt(s, 10); if (Number.isNaN(code)) code = null; }
        else { handle(code, s); code = null; }
      }
      if (onProgress && readBytes - lastTick > 8e6) { lastTick = readBytes; onProgress(readBytes / blob.size); await new Promise(r => setTimeout(r, 0)); }
      if (done) break;
    }
    finish(cur);
    // forme de chaque bloc : traits + contour des volumes (récursif, avec cache)
    const shapeCache = new Map();
    function shape(name, depth = 0) {
      if (shapeCache.has(name)) return shapeCache.get(name);
      const b = blocks[name]; if (!b || depth > 6) return { segs: [], pts: [] };
      const segs = b.segs.map(s => [s[0] - b.bx, s[1] - b.by, s[2] - b.bx, s[3] - b.by]);
      let pts = b.pts.map(p => [p[0] - b.bx, p[1] - b.by]);
      for (const i of b.ins) {
        const ch = shape(i.name, depth + 1), tf = tfIns(i);
        if (segs.length < 20000) for (const s of ch.segs) { const a = tf(s[0], s[1]), c = tf(s[2], s[3]); segs.push([a[0] - b.bx, a[1] - b.by, c[0] - b.bx, c[1] - b.by]); }
        for (const p of ch.pts) { const a = tf(p[0], p[1]); pts.push([a[0] - b.bx, a[1] - b.by]); }
      }
      if (pts.length > 64) pts = H(pts);
      const r = { segs, pts }; shapeCache.set(name, r); return r;
    }
    function tfIns(i) { const cs = Math.cos(i.r), sn = Math.sin(i.r); return (x, y) => { x *= i.sx; y *= i.sy; return [x * cs - y * sn + i.x, x * sn + y * cs + i.y]; }; }
    const k = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 }[units] || 0;
    const out = { blocks: {}, ents: [], scale: k, layers: {}, truncated: false };
    let budget = 600000;
    for (const m of model) {
      let segs = m.segs || [], pts = m.pts || [];
      if (m.ins) { const sh = shape(m.ins.name), tf = tfIns(m.ins); segs = sh.segs.map(s => { const a = tf(s[0], s[1]), c = tf(s[2], s[3]); return [a[0], a[1], c[0], c[1]]; }); pts = sh.pts.map(p => tf(p[0], p[1])); }
      if (pts.length > 2) { const h = H(pts); for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length]; segs.push([a[0], a[1], b[0], b[1]]); } }
      if (!segs.length) continue;
      if (budget <= 0) { out.truncated = true; break; }
      budget -= segs.length;
      out.ents.push({ block: m.ins ? m.ins.name : null, layer: m.layer, segs }); out.layers[m.layer] = (out.layers[m.layer] || 0) + 1;
    }
    for (const name in blocks) { const sh = shape(name); if (sh.segs.length || sh.pts.length > 2) { const s = sh.segs.slice(0, 4000); const h = sh.pts.length > 2 ? H(sh.pts) : []; for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length]; s.push([a[0], a[1], b[0], b[1]]); } out.blocks[name] = s; } }
    // maillages 3D des blocs (machines) : arêtes uniques, allégées
    out.meshes = {};
    for (const name in blocks) {
      const b = blocks[name]; if (!b.meshes.length) continue;
      const V = [], E = new Set(); let off = 0;
      for (const m of b.meshes) {
        const n = m.v.length / 3;
        for (let i = 0; i < n; i++) V.push(m.v[i * 3] - b.bx, m.v[i * 3 + 1] - b.by, m.v[i * 3 + 2] - b.bz);
        for (const fc of m.f) { const ids = fc.filter(x => x); for (let i = 0; i < ids.length; i++) { const a = ids[i], c2 = ids[(i + 1) % ids.length]; if (a < 0) continue; const ia = Math.abs(a) - 1 + off, ib = Math.abs(c2) - 1 + off; if (ia === ib) continue; E.add(ia < ib ? ia * 1e7 + ib : ib * 1e7 + ia); } }
        off += n;
      }
      let edges = [...E]; const step = Math.max(1, Math.ceil(edges.length / 2500)); if (step > 1) edges = edges.filter((_, i) => i % step === 0);
      const ea = new Uint32Array(edges.length * 2); edges.forEach((k2, i) => { ea[i * 2] = Math.floor(k2 / 1e7); ea[i * 2 + 1] = k2 % 1e7; });
      out.meshes[name] = { v: new Float32Array(V), e: ea };
    }
    if (!out.scale) { let mx = 0; for (const e of out.ents) for (const s of e.segs) mx = Math.max(mx, Math.abs(s[0]), Math.abs(s[1])); out.scale = mx && mx < 500 ? 1000 : 1; }
    return out;
  }
  function hullPts(P) {
    if (P.length < 3) return P.slice();
    const p = P.filter(q => Number.isFinite(q[0]) && Number.isFinite(q[1])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    up.pop(); lo.pop(); return lo.concat(up);
  }
  function blockFor(dxf, type) {
    if (!dxf) return null;
    const t = norm(type), words = String(type).split(/\s+/).slice(1).map(norm).filter(w => w.length > 2);
    for (const name in dxf.blocks) {
      const n = norm(name); if (!n) continue;
      if (n.includes(t) || t.includes(n) && n.length > 4 || (words.length && words.every(w => n.includes(w)))) return name;
    }
    return null;
  }

  /* ---------- préparation ---------- */
  function prepare(fixtures, dxf, structs) {
    const F = fixtures.filter(f => Number.isFinite(f.x) && Number.isFinite(f.y));
    const types = [...new Set(F.map(f => f.type))].sort();
    const legend = types.map((type, i) => ({ type, idx: i, color: COLORS[i % COLORS.length], cat: category(type), block: blockFor(dxf, type), qty: F.filter(f => f.type === type).length }));
    const byType = Object.fromEntries(legend.map(l => [l.type, l]));
    const groups = new Map();
    F.forEach(f => { const k = f.pos || 'Sans accroche'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); });
    const trusses = [...groups.entries()].map(([name, list]) => {
      const xs = list.map(f => f.x), ys = list.map(f => f.y), zs = list.map(f => f.z || 0).sort((a, b) => a - b);
      const dx = Math.max(...xs) - Math.min(...xs), dy = Math.max(...ys) - Math.min(...ys);
      return { name, list, axis: dx >= dy ? 'x' : 'y', z: zs[Math.floor(zs.length / 2)], len: Math.max(dx, dy) };
    }).sort((a, b) => b.z - a.z || a.name.localeCompare(b.name));
    const S = (structs || []).filter(s => Number.isFinite(s.x) && (s.len > 0 || s.top));
    return { F, legend, byType, trusses, structs: S, supports: [], objs: [] };
  }

  /* ---------- dessin commun ---------- */
  function labelBox(c, t, x, y, id, ad, scale) {
    const f1 = Math.round(19 * scale), f2 = Math.round(15 * scale);
    c.font = `800 ${f1}px Inter, Arial, sans-serif`; const w1 = c.measureText(id).width;
    c.font = `600 ${f2}px Inter, Arial, sans-serif`; const w2 = ad ? c.measureText(ad).width : 0;
    const w = Math.max(w1, w2) + 10 * scale, h = (ad ? f1 + f2 + 8 : f1 + 6) * 1;
    c.fillStyle = t.bg; c.globalAlpha = .85; c.fillRect(x - w / 2, y, w, h); c.globalAlpha = 1;
    c.textBaseline = 'top'; c.textAlign = 'center';
    c.font = `800 ${f1}px Inter, Arial, sans-serif`; c.fillStyle = t.ink; c.fillText(id, x, y + 2);
    if (ad) { c.font = `600 ${f2}px Inter, Arial, sans-serif`; c.fillStyle = t.mu; c.fillText(ad, x, y + f1 + 5); }
    c.textAlign = 'left';
  }
  const ua = f => f.univ && f.addr ? `${f.univ}.${String(f.addr).padStart(3, '0')}` : '';
  function fixtureMark(c, t, L, dxf, f, px, py, s, a, pxPerMm) {
    const col = t.bw ? t.ink : L.color, fill = t.bw ? (L.idx % 2 ? t.bg : t.ink) : L.color;
    const mesh = L.block && dxf && dxf.meshes && dxf.meshes[L.block];
    if (mesh && f && pxPerMm) {
      const k = (dxf.scale || 1) * pxPerMm, R = f.R, v = mesh.v, e = mesh.e, n = v.length / 3, sx = new Float32Array(n), sy = new Float32Array(n);
      const ca = Math.cos(a || 0), sa = Math.sin(a || 0);
      for (let i = 0; i < n; i++) { const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2]; let wx, wy;
        if (R) { wx = x * R[0] + y * R[3] + z * R[6]; wy = x * R[1] + y * R[4] + z * R[7]; } else { wx = x * ca - y * sa; wy = x * sa + y * ca; }
        sx[i] = px + wx * k; sy[i] = py - wy * k; }
      c.save(); c.strokeStyle = col; c.lineWidth = .9; c.globalAlpha = .9; c.beginPath();
      for (let i = 0; i < e.length; i += 2) { c.moveTo(sx[e[i]], sy[e[i]]); c.lineTo(sx[e[i + 1]], sy[e[i + 1]]); }
      c.stroke(); c.restore();
      return;
    }
    if (L.block && dxf && dxf.blocks[L.block] && pxPerMm) {
      const k = dxf.scale * pxPerMm, segs = dxf.blocks[L.block];
      c.save(); c.translate(px, py); c.rotate(-(a || 0)); c.strokeStyle = col; c.lineWidth = 2.2; c.beginPath();
      for (const sg of segs) { c.moveTo(sg[0] * k, -sg[1] * k); c.lineTo(sg[2] * k, -sg[3] * k); }
      c.stroke(); c.restore();
      // repère au centre pour la couleur
      c.fillStyle = col; c.beginPath(); c.arc(px, py, Math.max(3, s * .15), 0, Math.PI * 2); c.fill();
    } else symbol(c, L.cat, px, py, s, a, fill, col, t.bw);
  }
  function legendPanel(c, t, x, y, w, h, legend, title, supports) {
    c.textBaseline = 'top';
    c.font = '700 18px Inter, Arial, sans-serif'; c.fillStyle = t.mu; MIZ.tracked(c, (title || 'Légende').toUpperCase(), x, y, 2.6);
    let yy = y + 44; const rowH = 58;
    legend.forEach((L, i) => {
      if (yy + rowH > y + h) return;
      L.idx = i;
      fixtureMark(c, t, L, null, null, x + 26, yy + 18, 30, 0, 0);
      c.font = '700 22px Inter, Arial, sans-serif'; c.fillStyle = t.ink; c.fillText(MIZ.fit(c, L.type, w - 130), x + 64, yy + 2);
      c.font = '500 17px Inter, Arial, sans-serif'; c.fillStyle = t.mu; c.fillText(CAT_NAME[L.cat] + (L.block ? ' · forme DXF' : ''), x + 64, yy + 30);
      c.font = '900 26px Inter, Arial, sans-serif'; c.fillStyle = t.ac; const q = String(L.qty), qw = c.measureText(q).width; c.fillText(q, x + w - qw, yy + 6);
      yy += rowH;
    });
    if (supports && supports.length && yy + rowH <= y + h) {
      const cx = x + 26, cy = yy + 18, r = 13; c.strokeStyle = t.ac; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.moveTo(cx - 9, cy - 9); c.lineTo(cx + 9, cy + 9); c.moveTo(cx + 9, cy - 9); c.lineTo(cx - 9, cy + 9); c.stroke();
      c.font = '700 22px Inter, Arial, sans-serif'; c.fillStyle = t.ink; c.fillText('Point d’accroche', x + 64, yy + 2);
      c.font = '500 17px Inter, Arial, sans-serif'; c.fillStyle = t.mu; c.fillText('Moteur / palan / élingue', x + 64, yy + 30);
      c.font = '900 26px Inter, Arial, sans-serif'; c.fillStyle = t.ac; const q = String(supports.length), qw = c.measureText(q).width; c.fillText(q, x + w - qw, yy + 6);
    }
  }
  function scaleBar(c, t, x, y, pxPerMm) {
    const opts = [500, 1000, 2000, 5000, 10000]; let mm = opts.find(v => v * pxPerMm > 120) || 10000;
    const w = mm * pxPerMm; c.fillStyle = t.ink; c.fillRect(x, y, w, 6); c.fillRect(x, y - 8, 3, 22); c.fillRect(x + w - 3, y - 8, 3, 22);
    c.font = '700 18px Inter, Arial, sans-serif'; c.textBaseline = 'top'; c.fillText(`${mm / 1000} m`, x + w + 12, y - 6);
  }

  // éléments de structure : du point d'origine le long de leur axe
  const trussW = type => /h40|40v|x40|f34|f44/i.test(type) ? 400 : /h30|30v|x30|f33|f43/i.test(type) ? 300 : /f24|f23|h20|20/i.test(type) ? 220 : 300;
  function poly2(c, V, P, fill, stroke, lw) {
    if (!P || P.length < 2) return; c.beginPath(); P.forEach(([x, y], i) => i ? c.lineTo(V.X(x), V.Y(y)) : c.moveTo(V.X(x), V.Y(y))); c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1.2; c.stroke(); }
  }
  function drawObjects(c, t, V, objs, key) {
    c.save(); c.globalAlpha = .7;
    objs.slice().sort((a, b) => (a.zmax || 0) - (b.zmax || 0)).forEach(o => poly2(c, V, o[key], null, t.gr, 1.1));
    c.restore();
  }
  function drawStructsTop(c, t, V, structs) {
    structs.forEach(s => {
      if (s.top) { poly2(c, V, s.top, t.alt, t.ink, 1.6); return; }
      const w = trussW(s.type), ca = Math.cos(s.a || 0), sa = Math.sin(s.a || 0), nx = -sa * w / 2, ny = ca * w / 2;
      const x1 = s.x + ca * s.len, y1 = s.y + sa * s.len;
      const P = [[s.x + nx, s.y + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [s.x - nx, s.y - ny]];
      c.beginPath(); P.forEach(([x, y], i) => i ? c.lineTo(V.X(x), V.Y(y)) : c.moveTo(V.X(x), V.Y(y))); c.closePath();
      c.fillStyle = t.alt; c.fill(); c.strokeStyle = t.gr; c.lineWidth = 1.6; c.stroke();
      // croisillons façon treillis
      const n = Math.max(1, Math.round(s.len / 500)); c.beginPath();
      for (let k = 0; k < n; k++) { const a0 = k / n * s.len, a1 = (k + 1) / n * s.len;
        c.moveTo(V.X(s.x + ca * a0 + nx), V.Y(s.y + sa * a0 + ny)); c.lineTo(V.X(s.x + ca * a1 - nx), V.Y(s.y + sa * a1 - ny)); }
      c.lineWidth = .8; c.stroke();
    });
  }
  /* ---------- vues ---------- */
  function fitBox(minX, minY, maxX, maxY, area, pad) {
    const w = Math.max(1, maxX - minX), h = Math.max(1, maxY - minY);
    const k = Math.min((area.w - 2 * pad) / w, (area.h - 2 * pad) / h);
    const ox = area.x + (area.w - w * k) / 2 - minX * k, oy = area.y + (area.h + h * k) / 2 + minY * k;
    return { k, X: x => ox + x * k, Y: y => oy - y * k };
  }
  function topView(c, t, area, data, dxf, opts) {
    const LEG = 460, A = { x: area.x, y: area.y, w: area.w - LEG - 40, h: area.h };
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    data.F.forEach(f => { minX = Math.min(minX, f.x); maxX = Math.max(maxX, f.x); minY = Math.min(minY, f.y); maxY = Math.max(maxY, f.y); });
    data.structs.forEach(s => { const P = s.top || [[s.x, s.y], [s.x + Math.cos(s.a || 0) * s.len, s.y + Math.sin(s.a || 0) * s.len]]; P.forEach(([x, y]) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }); });
    if (opts.objFit && data.objs) data.objs.forEach(o => (o.top || []).forEach(([x, y]) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }));
    if (dxf && opts.dxfFit) dxf.ents.filter(e => !opts.isOn || opts.isOn(e.layer)).forEach(e => e.segs.forEach(s => { const k = dxf.scale; minX = Math.min(minX, s[0] * k, s[2] * k); maxX = Math.max(maxX, s[0] * k, s[2] * k); minY = Math.min(minY, s[1] * k, s[3] * k); maxY = Math.max(maxY, s[1] * k, s[3] * k); }));
    const m = 1200; const V = fitBox(minX - m, minY - m, maxX + m, maxY + m, A, 20);
    c.save(); c.beginPath(); c.rect(A.x, A.y, A.w, A.h); c.clip();
    if (dxf) {
      const skip = new Set(data.legend.map(l => l.block).filter(Boolean));
      // le fond DXF est préparé une fois (Path2D) puis réutilisé à chaque dessin
      const key = Object.keys(dxf.layers).filter(l => !opts.isOn || opts.isOn(l)).join('|') + '#' + [...skip].join('|');
      if (dxf._key !== key) {
        const P2 = new Path2D(), k = dxf.scale;
        for (const e of dxf.ents) { if (e.block && skip.has(e.block) || opts.isOn && !opts.isOn(e.layer)) continue; for (const s of e.segs) { P2.moveTo(s[0] * k, s[1] * k); P2.lineTo(s[2] * k, s[3] * k); } }
        dxf._path = P2; dxf._key = key;
      }
      c.save(); c.transform(V.k, 0, 0, -V.k, V.X(0), V.Y(0)); c.globalAlpha = .55; c.strokeStyle = t.gr; c.lineWidth = 1.2 / V.k; c.stroke(dxf._path); c.restore();
    }
    // structure réelle du MVR, sinon ponts déduits des machines
    if (data.objs && data.objs.length) drawObjects(c, t, V, data.objs, 'top');
    if (data.structs.length) drawStructsTop(c, t, V, data.structs);
    else data.trusses.forEach(tr => {
      if (tr.list.length < 2 || tr.name === 'Sans accroche') return;
      const xs = tr.list.map(f => f.x), ys = tr.list.map(f => f.y), w = 300 * V.k;
      c.fillStyle = t.alt; c.strokeStyle = t.gr; c.lineWidth = 1.5;
      if (tr.axis === 'x') { const y = ys.reduce((a, b) => a + b) / ys.length; c.fillRect(V.X(Math.min(...xs) - 400), V.Y(y) - w / 2, (Math.max(...xs) - Math.min(...xs) + 800) * V.k, w); }
      else { const x = xs.reduce((a, b) => a + b) / xs.length; c.fillRect(V.X(x) - w / 2, V.Y(Math.max(...ys) + 400), w, (Math.max(...ys) - Math.min(...ys) + 800) * V.k); }
    });
    (data.supports || []).forEach(p => { const x = V.X(p.x), y = V.Y(p.y), r = Math.max(9, Math.min(18, 260 * V.k));
      c.strokeStyle = t.ac; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.moveTo(x - r * .7, y - r * .7); c.lineTo(x + r * .7, y + r * .7); c.moveTo(x + r * .7, y - r * .7); c.lineTo(x - r * .7, y + r * .7); c.stroke(); });
    const s = Math.max(14, Math.min(34, 420 * V.k)), lab = Math.max(.75, Math.min(1.2, s / 26));
    data.F.forEach(f => fixtureMark(c, t, data.byType[f.type], dxf, f, V.X(f.x), V.Y(f.y), s, f.a, V.k));
    if (opts.labels) data.F.forEach(f => labelBox(c, t, V.X(f.x), V.Y(f.y) + s * .7, String(f.fid || ''), ua(f), lab));
    c.restore();
    scaleBar(c, t, A.x + 10, A.y + A.h - 24, V.k);
    c.font = '700 18px Inter, Arial, sans-serif'; c.fillStyle = t.mu; c.textBaseline = 'top'; c.textAlign = 'center';
    MIZ.tracked(c, 'PUBLIC', A.x + A.w / 2 - 40, A.y + A.h - 30, 3); c.textAlign = 'left';
    legendPanel(c, t, area.x + area.w - LEG, area.y, LEG, area.h, data.legend, null, data.supports);
  }
  function faceView(c, t, area, data) {
    const LEG = 460, A = { x: area.x, y: area.y, w: area.w - LEG - 40, h: area.h };
    const xs = data.F.map(f => f.x), zs = data.F.map(f => f.z || 0);
    const V = fitBox(Math.min(...xs) - 1500, 0, Math.max(...xs) + 1500, Math.max(...zs, 1000) + 1500, A, 30);
    c.fillStyle = t.gr; c.fillRect(A.x, V.Y(0), A.w, 4);
    if (data.objs && data.objs.length) drawObjects(c, t, V, data.objs, 'face');
    data.structs.forEach(s => { if (s.face) { poly2(c, V, s.face, t.alt, t.ink, 1.4); return; } const x1 = s.x + Math.cos(s.a || 0) * s.len, w = trussW(s.type) * V.k, vertical = Math.abs(Math.cos(s.a || 0)) < .2 && s.len > 0;
      c.fillStyle = t.alt; c.strokeStyle = t.gr; c.lineWidth = 1.4;
      const xa = V.X(Math.min(s.x, x1)), xb = V.X(Math.max(s.x, x1)); c.fillRect(xa, V.Y(s.z || 0) - w / 2, Math.max(w, xb - xa), w); c.strokeRect(xa, V.Y(s.z || 0) - w / 2, Math.max(w, xb - xa), w); });
    data.trusses.forEach(tr => {
      if (tr.name === 'Sans accroche') return;
      const y = V.Y(tr.z), x0 = V.X(Math.min(...tr.list.map(f => f.x)) - 400), x1 = V.X(Math.max(...tr.list.map(f => f.x)) + 400);
      c.fillStyle = t.alt; c.fillRect(x0, y - 150 * V.k - 6, Math.max(8, x1 - x0), Math.max(10, 300 * V.k));
      c.font = '700 18px Inter, Arial, sans-serif'; c.fillStyle = t.mu; c.textBaseline = 'bottom';
      c.fillText(`${tr.name} · +${(tr.z / 1000).toFixed(2).replace('.', ',')} m`, x0, y - 150 * V.k - 12);
    });
    const s = Math.max(14, Math.min(30, 420 * V.k));
    data.F.forEach(f => fixtureMark(c, t, data.byType[f.type], null, f, V.X(f.x), V.Y(f.z || 0), s, 0, 0));
    c.textBaseline = 'top'; scaleBar(c, t, A.x + 10, A.y + A.h - 24, V.k);
    legendPanel(c, t, area.x + area.w - LEG, area.y, LEG, area.h, data.legend);
  }
  function trussView(c, t, area, data, tr, dxf) {
    const list = [...tr.list].sort((a, b) => tr.axis === 'x' ? a.x - b.x : b.y - a.y);
    const pos = f => tr.axis === 'x' ? f.x : -f.y;
    const p0 = Math.min(...list.map(pos)), p1 = Math.max(...list.map(pos));
    const A = { x: area.x + 40, y: area.y, w: area.w - 80, h: area.h };
    const span = Math.max(1000, p1 - p0), k = Math.min((A.w - 200) / span, .25);
    const cx = A.x + A.w / 2, X = p => cx + (p - (p0 + p1) / 2) * k, Y = A.y + A.h * .42;
    c.fillStyle = t.alt; c.fillRect(X(p0) - 70, Y - 26, (p1 - p0) * k + 140, 52);
    c.font = '700 20px Inter, Arial, sans-serif'; c.fillStyle = t.mu; c.textBaseline = 'top';
    c.fillText(`Longueur équipée ≈ ${(span / 1000).toFixed(1).replace('.', ',')} m · hauteur +${((tr.z || 0) / 1000).toFixed(2).replace('.', ',')} m · ${list.length} machines`, X(p0) - 70, Y + 60 + 150);
    // espacement des étiquettes : on alterne haut / bas si elles sont trop serrées
    const s = 44, tight = list.length > 1 && (span * k) / (list.length - 1) < 130;
    list.forEach((f, i) => {
      const L = data.byType[f.type], x = X(pos(f));
      fixtureMark(c, t, L, null, f, x, Y, s, 0, 0);
      const up = tight && i % 2;
      labelBox(c, t, x, up ? Y - s - 64 : Y + s * .8, String(f.fid || ''), ua(f), 1.25);
    });
    // légende du pont
    const leg = data.legend.map(l => ({ ...l, qty: list.filter(f => f.type === l.type).length })).filter(l => l.qty);
    let x = A.x, y = A.y + A.h - 70;
    leg.forEach(L => { L.idx = data.legend.findIndex(l => l.type === L.type); fixtureMark(c, t, L, null, null, x + 20, y + 20, 30, 0, 0);
      c.font = '700 22px Inter, Arial, sans-serif'; c.fillStyle = t.ink; c.textBaseline = 'top'; const label = `${L.qty} × ${L.type}`; c.fillText(label, x + 50, y + 8); x += 80 + c.measureText(label).width; });
  }

  return { dropLayer, parseDxf, parseDxfStream, prepare, topView, faceView, trussView, category, COLORS };
})();
