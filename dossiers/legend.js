/* Lecture d'une capture de légende (Capture) : une ligne = icône colorée + nom.
   Renvoie pour chaque ligne une icône renforcée (fond transparent, couleur d'origine)
   et le texte en masque (noir + alpha) à recolorer selon le thème. */
const LEGEND = (() => {
  function parse(img) {
    const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const D = g.getImageData(0, 0, W, H).data;
    const at = (x, y) => (y * W + x) * 4;
    // fond = couleur la plus claire du coin haut droit
    const bg = [D[at(W - 2, 2)], D[at(W - 2, 2) + 1], D[at(W - 2, 2) + 2]];
    const ink = new Uint8Array(W * H), kind = new Uint8Array(W * H); // 1 texte, 2 icône
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = at(x, y), r = D[i], gg = D[i + 1], b = D[i + 2];
      const d = Math.max(Math.abs(r - bg[0]), Math.abs(gg - bg[1]), Math.abs(b - bg[2]));
      if (d < 22) continue;
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
      ink[y * W + x] = 1; kind[y * W + x] = (mx - mn < 40 && mx < 150) ? 1 : 2;
    }
    // ignorer les traits verticaux pleine hauteur (bord de cadre)
    for (let x = 0; x < W; x++) { let n = 0; for (let y = 0; y < H; y++) n += ink[y * W + x]; if (n > H * .6) for (let y = 0; y < H; y++) ink[y * W + x] = 0; }
    for (let y = 0; y < H; y++) { let n = 0; for (let x = 0; x < W; x++) n += ink[y * W + x]; if (n > W * .6) for (let x = 0; x < W; x++) ink[y * W + x] = 0; }
    // bandes horizontales
    const rowN = new Array(H).fill(0); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) rowN[y] += ink[y * W + x];
    const bands = []; let s = -1, gap = 0;
    for (let y = 0; y < H; y++) {
      if (rowN[y]) { if (s < 0) s = y; gap = 0; }
      else if (s >= 0 && ++gap > Math.max(6, H * .012)) { bands.push([s, y - gap]); s = -1; gap = 0; }
    }
    if (s >= 0) bands.push([s, H - 1]);
    const rows = [];
    for (const [y0, y1] of bands) {
      if (y1 - y0 < 6) continue;
      const box = k => { let a = W, b = -1, c = H, d = -1; for (let y = y0; y <= y1; y++) for (let x = 0; x < W; x++) { const p = y * W + x; if (ink[p] && kind[p] === k) { if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; } } return b < 0 ? null : { x: a, y: c, w: b - a + 1, h: d - c + 1 }; };
      const tb = box(1), ib = box(2);
      if (!tb) continue;
      // l'icône est ce qui est à gauche du texte
      let icon = null;
      if (ib && ib.x < tb.x) {
        let a = W, b = -1, c = H, d = -1;
        for (let y = y0; y <= y1; y++) for (let x = 0; x < tb.x - 4; x++) { const p = y * W + x; if (ink[p]) { if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; } }
        if (b >= 0) icon = iconCanvas(D, W, bg, { x: a, y: c, w: b - a + 1, h: d - c + 1 });
      }
      rows.push({ icon, txt: textCanvas(D, W, bg, tb) });
    }
    return rows;
  }
  // icône : agrandie ×3, traits épaissis, couleur saturée, fond transparent
  function iconCanvas(D, W, bg, b) {
    const S = 3, P = 4, w = b.w + P * 2, h = b.h + P * 2;
    const a = new Float32Array(w * h), col = new Float32Array(w * h * 3);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      const i = ((b.y + y) * W + b.x + x) * 4, r = D[i], g = D[i + 1], bb = D[i + 2];
      const d = Math.max(bg[0] - r, bg[1] - g, bg[2] - bb, 0) / 255; if (d < .06) continue;
      const k = (y + P) * w + x + P; a[k] = Math.min(1, d * 3.2);
      const m = Math.min(r, g, bb), M = Math.max(r, g, bb), sp = Math.max(1, M - m);
      // pousse la couleur vers sa teinte pure (les traits fins de Capture sont très pâles)
      [r, g, bb].forEach((v, j) => col[k * 3 + j] = Math.round(((v - m) / sp) * 235));
    }
    const o = document.createElement('canvas'); o.width = w * S; o.height = h * S;
    const g = o.getContext('2d'), im = g.createImageData(o.width, o.height), Q = im.data;
    for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) {
      let best = 0, bk = -1; const cx = Math.floor(x / S), cy = Math.floor(y / S);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = cx + dx, Y = cy + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = Y * w + X; if (a[k] > best) { best = a[k]; bk = k; } }
      if (bk < 0) continue; const q = (y * o.width + x) * 4;
      Q[q] = col[bk * 3]; Q[q + 1] = col[bk * 3 + 1]; Q[q + 2] = col[bk * 3 + 2]; Q[q + 3] = Math.round(best * 255);
    }
    g.putImageData(im, 0, 0); return o;
  }
  // texte : masque noir + alpha
  function textCanvas(D, W, bg, b) {
    const o = document.createElement('canvas'); o.width = b.w + 4; o.height = b.h + 4;
    const g = o.getContext('2d'), im = g.createImageData(o.width, o.height), Q = im.data;
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      const i = ((b.y + y) * W + b.x + x) * 4, L = D[i] * .3 + D[i + 1] * .59 + D[i + 2] * .11, Lb = bg[0] * .3 + bg[1] * .59 + bg[2] * .11;
      const al = Math.max(0, Math.min(1, (Lb - L) / Math.max(40, Lb - 30)));
      const q = ((y + 2) * o.width + x + 2) * 4; Q[q + 3] = Math.round(al * 255);
    }
    g.putImageData(im, 0, 0); return o;
  }
  // retire le dernier mot s'il est entre parenthèses, ex. « (52) »
  function strip(img) {
    if (img._s) return img._s;
    const w = img.width, h = img.height, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const A = g.getImageData(0, 0, w, h).data, col = [];
    for (let x = 0; x < w; x++) { let t = -1, b = -1; for (let y = 0; y < h; y++) if (A[(y * w + x) * 4 + 3] > 70) { if (t < 0) t = y; b = y; } col.push(t < 0 ? null : [t, b]); }
    const gl = []; let cur = null;
    col.forEach((v, x) => { if (v) { if (!cur) cur = { x0: x, x1: x, t: v[0], b: v[1] }; else { cur.x1 = x; cur.t = Math.min(cur.t, v[0]); cur.b = Math.max(cur.b, v[1]); } } else if (cur) { gl.push(cur); cur = null; } });
    if (cur) gl.push(cur);
    if (gl.length < 3) return img._s = img;
    const top = Math.min(...gl.map(q => q.t)), bot = Math.max(...gl.map(q => q.b)), H = bot - top + 1;
    const bs = gl.map(q => q.b).sort((a, b) => a - b), base = bs[Math.floor(bs.length / 2)];
    const par = q => (q.x1 - q.x0 + 1) < H * .4 && q.b > base + H * .06 && q.t <= top + H * .15;
    // « ) » final, puis on remonte jusqu'au « ( » précédé d'un espace
    if (!par(gl[gl.length - 1])) return img._s = img;
    let start = -1; for (let k = gl.length - 2; k > 0 && k >= gl.length - 8; k--) if (par(gl[k]) && gl[k].x0 - gl[k - 1].x1 > H * .12) { start = k; break; }
    if (start < 1) return img._s = img;
    const cut = Math.max(1, gl[start - 1].x1 + 3), o = document.createElement('canvas'); o.width = cut; o.height = h;
    o.getContext('2d').drawImage(img, 0, 0); return img._s = o;
  }
  // recolore un masque (cache par couleur)
  function tint(img0, color) {
    const img = strip(img0);
    img._t = img._t || {}; if (img._t[color]) return img._t[color];
    const o = document.createElement('canvas'); o.width = img.width; o.height = img.height;
    const g = o.getContext('2d'); g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, o.width, o.height);
    return img._t[color] = o;
  }
  const toBlob = cv => new Promise(ok => cv.toBlob(ok, 'image/png'));
  return { parse, tint, strip, toBlob };
})();
