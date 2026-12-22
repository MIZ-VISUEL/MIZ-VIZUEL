// MIZ VISUEL — Dossiers · lecture des PDF des apps SYNO et RACK · v1.2.0
// Trie les pages, garde l'essentiel (schéma, tableau des appareils, faces de rack, liste de montage)
// et le condense en 1 à 2 pages A3 du dossier technique.
'use strict';
const SYNORACK = (() => {
  const SCALE = 2.4;
  const flat = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9·.]/g, '');

  async function open(blob) {
    if (window.pdfjsLib && !pdfjsLib.GlobalWorkerOptions.workerSrc) pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
    return pdfjsLib.getDocument({ data: await blob.arrayBuffer() }).promise;
  }
  async function renderPage(pdf, n) {
    const page = await pdf.getPage(n), vp = page.getViewport({ scale: SCALE });
    const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
    await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    const tc = await page.getTextContent();
    const items = tc.items.filter(i => i.str && i.str.trim()).map(i => { const [x, y] = vp.convertToViewportPoint(i.transform[4], i.transform[5]); return { s: i.str, x, y }; });
    return { cv, items, text: items.map(i => i.s).join(' '), flat: flat(items.map(i => i.s).join('')) };
  }
  // découpe une zone (en fractions de page) puis retire le fond autour du contenu
  function crop(cv, fx0, fy0, fx1, fy1, pad = 14) {
    const c = cv.getContext('2d'), X0 = Math.round(cv.width * fx0), Y0 = Math.round(cv.height * fy0), X1 = Math.round(cv.width * fx1), Y1 = Math.round(cv.height * fy1);
    const w = X1 - X0, h = Y1 - Y0; if (w < 10 || h < 10) return null;
    const d = c.getImageData(X0, Y0, w, h).data, b0 = c.getImageData(4, 4, 1, 1).data, bg = [b0[0], b0[1], b0[2]];
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4;
      if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 60) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    }
    if (maxX < 0) return null;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad); maxX = Math.min(w, maxX + pad); maxY = Math.min(h, maxY + pad);
    const out = document.createElement('canvas'); out.width = maxX - minX; out.height = maxY - minY;
    out.getContext('2d').drawImage(cv, X0 + minX, Y0 + minY, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }
  const yOf = (pg, re) => { const it = pg.items.find(i => re.test(flat(i.s))); return it ? it.y / pg.cv.height : null; };

  async function readSyno(blob) {
    const pdf = await open(blob), res = { diagram: null, table: null, devices: null, cables: null };
    for (let n = 1; n <= pdf.numPages; n++) {
      const pg = await renderPage(pdf, n), f = pg.flat;
      if (f.includes('RAPPORTVLAN') || f.includes('SYNOPTIQUERESEAU') && n === 1) continue;
      if (f.includes('APPAREILS&CABLES') || f.includes('APPAREILSCABLES')) { if (!res.table) { res.table = crop(pg.cv, .015, .07, .985, .93); res.devices = crop(pg.cv, .015, .07, .505, .93); res.cables = crop(pg.cv, .505, .07, .985, .93); } continue; }
      if (!res.diagram) res.diagram = crop(pg.cv, .01, .015, .99, .79);
    }
    return res;
  }
  async function readRack(blob) {
    const pdf = await open(blob), racks = new Map();
    for (let n = 1; n <= pdf.numPages; n++) {
      const pg = await renderPage(pdf, n), f = pg.flat;
      if (f.includes('PREMONTAGERACKS')) continue;
      const head = pg.items.find(i => /·\s*\d+\s*U\s*$/i.test(i.s) && pg.items.indexOf(i) < 40);
      const name = head ? head.s.trim() : 'Rack';
      if (!racks.has(name)) racks.set(name, { name, empty: false });
      const r = racks.get(name);
      if (f.includes('LISTEDEMONTAGE')) {
        if (/RACKVIDE/.test(f)) r.empty = true;
        const y0 = yOf(pg, /^OCCUPATION/) ?? .1, y1 = yOf(pg, /^NOTESDEMONTAGE/) ?? .7;
        r.list = crop(pg.cv, .03, Math.max(0, y0 - .02), .97, y1 - .01);
      } else if (f.includes('VUEDECOTE')) continue;
      else if (f.includes('FACEARRIERE')) r.back = crop(pg.cv, .03, .1, .97, .915);
      else if (f.includes('FACEAVANT')) r.front = crop(pg.cv, .03, .1, .97, .915);
    }
    return [...racks.values()].filter(r => !r.empty && (r.front || r.list));
  }

  // version claire pour l'impression noir et blanc
  const invCache = new WeakMap();
  function forPrint(cv, bw) {
    if (!bw || !cv) return cv;
    if (invCache.has(cv)) return invCache.get(cv);
    const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height;
    const c = o.getContext('2d'); c.drawImage(cv, 0, 0);
    const d = c.getImageData(0, 0, o.width, o.height), p = d.data;
    // fond noir → blanc ; chaque trait est renforcé (les gris foncés du PDF deviennent bien lisibles)
    const bg = p[0] * .3 + p[1] * .59 + p[2] * .11;
    for (let i = 0; i < p.length; i += 4) { const L = p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11; const g = 255 - Math.max(0, Math.min(255, (L - bg - 3) * 4.4)); p[i] = p[i + 1] = p[i + 2] = g; }
    c.putImageData(d, 0, 0); invCache.set(cv, o); return o;
  }
  function fitIn(c, img, x, y, w, h) {
    if (!img) return 0;
    const r = Math.min(w / img.width, h / img.height), iw = img.width * r, ih = img.height * r;
    c.drawImage(img, x + (w - iw) / 2, y, iw, ih); return ih;
  }
  function label(c, t, x, y, s) { c.font = '700 18px Inter, Arial, sans-serif'; c.fillStyle = t.mu; c.textBaseline = 'top'; MIZ.tracked(c, s.toUpperCase(), x, y, 2.6); }

  function pageSyno(c, t, A, syno) {
    const bw = t.bw, gap = 50;
    if (!syno.devices) { label(c, t, A.x, A.y, 'Schéma réseau'); fitIn(c, forPrint(syno.diagram, bw), A.x, A.y + 32, A.w, A.h - 40); return; }
    const wl = Math.round(A.w * .58), xr = A.x + wl + gap, wr = A.w - wl - gap;
    label(c, t, A.x, A.y, 'Schéma réseau');
    fitIn(c, forPrint(syno.diagram, bw), A.x, A.y + 32, wl, A.h - 40);
    label(c, t, xr, A.y, 'Appareils · IP');
    const hc = syno.cables ? Math.min(260, syno.cables.height * wr / syno.cables.width) : 0;
    const h1 = fitIn(c, forPrint(syno.devices, bw), xr, A.y + 32, wr, A.h - 40 - (hc ? hc + 50 : 0));
    if (syno.cables) fitIn(c, forPrint(syno.cables, bw), xr, A.y + 32 + h1 + 40, wr, hc);
  }
  function pageRacks(c, t, A, racks) {
    const bw = t.bw, rows = racks.length, gap = 40, rh = (A.h - gap * (rows - 1)) / rows;
    racks.forEach((r, k) => {
      const y = A.y + k * (rh + gap), cols = [r.front, r.back, r.list].filter(Boolean);
      const titles = [r.front && 'Face avant', r.back && 'Face arrière', r.list && 'Liste de montage'].filter(Boolean);
      // largeurs : les faces sont étroites, la liste prend le reste
      const wFace = Math.min(560, (A.w - 2 * gap) * .27), wList = A.w - (cols.length - 1) * (wFace + gap);
      c.font = '900 30px Inter, Arial, sans-serif'; c.fillStyle = t.ink; c.textBaseline = 'top'; c.fillText(r.name.toUpperCase(), A.x, y);
      let x = A.x;
      cols.forEach((img, j) => {
        const isList = img === r.list, w = isList ? wList : wFace;
        label(c, t, x, y + 46, titles[j]);
        fitIn(c, forPrint(img, bw), x, y + 76, w, rh - 80);
        x += w + gap;
      });
    });
  }
  // n'importe quel PDF : une image par page
  async function pdfImages(blob) {
    const pdf = await open(blob), out = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n), vp = page.getViewport({ scale: 2 });
      const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      out.push(await new Promise(ok => cv.toBlob(ok, 'image/jpeg', .9)));
      cv.width = cv.height = 0;
    }
    return out;
  }
  return { readSyno, readRack, pageSyno, pageRacks, pdfImages };
})();
