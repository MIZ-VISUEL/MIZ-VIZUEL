// MIZ VISUEL — Dossiers · outils communs · v1.0.2
// Tout est gardé dans le navigateur de chaque personne (IndexedDB) : projets, images, prestataires.
'use strict';
const MIZ = (() => {
  const VERSION = '1.13.0';

  /* ---------- base locale ---------- */
  let dbp = null;
  function idb() {
    if (dbp) return dbp;
    dbp = new Promise((ok, ko) => {
      const r = indexedDB.open('miz-dossiers', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('projets', { keyPath: 'id' });
        d.createObjectStore('images');
        d.createObjectStore('prestas', { keyPath: 'id' });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await idb();
    return new Promise((ok, ko) => {
      const t = d.transaction(store, mode), s = t.objectStore(store);
      const req = fn(s);
      t.oncomplete = () => ok(req && req.result);
      t.onerror = () => ko(t.error);
    });
  }
  const get = (st, k) => tx(st, 'readonly', s => s.get(k));
  const put = (st, v, k) => tx(st, 'readwrite', s => k === undefined ? s.put(v) : s.put(v, k));
  const del = (st, k) => tx(st, 'readwrite', s => s.delete(k));
  const all = st => tx(st, 'readonly', s => s.getAll());
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  async function saveImage(blob) { const id = uid(); await put('images', blob, id); return id; }
  async function imageURL(id) { const b = await get('images', id); return b ? URL.createObjectURL(b) : null; }
  async function loadStored(id) { const u = await imageURL(id); return u ? loadImg(u) : null; }

  async function prestas() {
    let list = await all('prestas');
    if (!list.length) {
      try {
        const b = await (await fetch('img/presta-empreinte.png')).blob();
        const id = await saveImage(b);
        const p = { id: uid(), name: 'Empreinte Production', image: id, at: Date.now() };
        await put('prestas', p); list = [p];
      } catch (_) {}
    }
    return list.sort((a, b) => a.at - b.at);
  }

  /* ---------- téléchargement ---------- */
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  const fileSlug = s => (s || 'PROJET').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'PROJET';

  /* ---------- dessin ---------- */
  const loadImg = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  function coverF(c, img, x, y, w, h, fx = .5, fy = .5, z = 1) {
    if (!img) return;
    const r = Math.max(w / img.width, h / img.height) * z, iw = img.width * r, ih = img.height * r;
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.drawImage(img, x - (iw - w) * fx, y - (ih - h) * fy, iw, ih); c.restore();
  }
  function contain(c, img, x, y, w, h, alignLeft) {
    if (!img) return 0;
    const r = Math.min(w / img.width, h / img.height), iw = img.width * r, ih = img.height * r;
    c.drawImage(img, alignLeft ? x : x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); return iw;
  }
  function poly(c, pts, col, a = 1) {
    c.save(); c.globalAlpha = a; c.fillStyle = col; c.beginPath();
    pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); c.restore();
  }
  function tracked(c, t, x, y, sp) { let cx = x; for (const ch of t) { c.fillText(ch, cx, y); cx += c.measureText(ch).width + sp; } return cx - x - sp; }
  function measureTracked(c, t, sp) { let w = 0; for (const ch of t) w += c.measureText(ch).width + sp; return w - sp; }
  const font = (c, w, s) => c.font = `${w} ${s}px Inter, Arial, sans-serif`;
  function wrap(c, t, maxW) {
    const out = []; let line = '';
    for (const w of String(t).split(/\s+/).filter(Boolean)) {
      const tr = line ? line + ' ' + w : w;
      if (c.measureText(tr).width > maxW && line) { out.push(line); line = w; } else line = tr;
    }
    if (line) out.push(line); return out;
  }
  function fit(c, t, maxW) { if (c.measureText(t).width <= maxW) return t; let s = t; while (s.length > 1 && c.measureText(s + '…').width > maxW) s = s.slice(0, -1); return s + '…'; }
  const slant = h => Math.tan(7 * Math.PI / 180) * h;
  function dot(c, x, y, s, col) { poly(c, [[x + 2, y], [x + s + 2, y], [x + s - 2, y + s], [x - 2, y + s]], col); }

  /* ---------- logos prestataires : détourage ---------- */
  async function cleanLogo(file) {
    const img = await loadImg(URL.createObjectURL(file));
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const c = cv.getContext('2d'); c.drawImage(img, 0, 0);
    const d = c.getImageData(0, 0, cv.width, cv.height), p = d.data;
    let transp = false; for (let i = 3; i < p.length; i += 16) if (p[i] < 250) { transp = true; break; }
    const lum = i => p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11;
    if (!transp) {
      const corner = (lum(0) + lum((cv.width - 1) * 4) + lum(((cv.height - 1) * cv.width) * 4)) / 3, dark = corner < 128;
      for (let i = 0; i < p.length; i += 4) { let l = lum(i); if (!dark) l = 255 - l; p[i] = p[i + 1] = p[i + 2] = 240; p[i + 3] = Math.max(0, Math.min(255, (l - 30) * 255 / 200)); }
    } else for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = 240;
    c.putImageData(d, 0, 0);
    return new Promise(ok => cv.toBlob(ok, 'image/png'));
  }
  // version noire d'un logo blanc (pour l'impression noir et blanc)
  function darken(img) {
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const c = cv.getContext('2d'); c.drawImage(img, 0, 0);
    c.globalCompositeOperation = 'source-in'; c.fillStyle = '#0B0B0B'; c.fillRect(0, 0, cv.width, cv.height);
    return cv;
  }

  /* ---------- sauvegarde automatique ---------- */
  function autosaver(fn, onState) {
    let t = 0, busy = false, again = false;
    async function run() {
      if (busy) { again = true; return; }
      busy = true; onState && onState('…');
      try { await fn(); onState && onState('Enregistré'); } catch (e) { onState && onState('Non enregistré'); }
      busy = false; if (again) { again = false; run(); }
    }
    return now => { clearTimeout(t); t = setTimeout(run, now ? 30 : 800); };
  }

  /* ---------- écran de chargement ---------- */
  let ld = null;
  function busy(title, frac, sub) {
    if (!ld) {
      ld = document.createElement('div'); ld.className = 'loader'; ld.setAttribute('role', 'status'); ld.setAttribute('aria-live', 'polite');
      ld.innerHTML = '<div class="lb"><img src="img/logo-h.png" alt="MIZ VISUEL"><b></b><div class="bar"><i></i></div><span></span></div>';
      document.body.appendChild(ld);
    }
    ld.hidden = false; ld.querySelector('b').textContent = title;
    const bar = ld.querySelector('.bar'), i = bar.querySelector('i');
    if (typeof frac === 'number') { bar.classList.remove('ind'); i.style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%'; ld.querySelector('span').textContent = sub || Math.round(frac * 100) + ' %'; }
    else { bar.classList.add('ind'); i.style.width = ''; ld.querySelector('span').textContent = sub || ''; }
  }
  function idle() { if (ld) ld.hidden = true; }

  return { VERSION, busy, idle, get, put, del, all, uid, saveImage, imageURL, loadStored, prestas, download, fileSlug,
    loadImg, coverF, contain, poly, tracked, measureTracked, font, wrap, fit, slant, dot, cleanLogo, darken, autosaver };
})();
