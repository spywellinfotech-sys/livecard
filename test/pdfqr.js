// Decodes every QR in PNG pages (made by pdftoppm from the printer PDFs) and prints what each QR opens.
const fs = require('fs'), { PNG } = require('pngjs'), jsQR = require('jsqr');
for (const f of process.argv.slice(2)) {
  const png = PNG.sync.read(fs.readFileSync(f)), W = png.width, H = png.height, found = new Set();
  // scan tiles so several QRs on one page are found
  const T = [[0, 0, W, H], [0, 0, W / 2, H], [W / 2, 0, W / 2, H], [0, 0, W, H / 2], [0, H / 2, W, H / 2]];
  for (const [x0, y0, w, h] of T) {
    const X = Math.floor(x0), Y = Math.floor(y0), w2 = Math.floor(w), h2 = Math.floor(h), d = new Uint8ClampedArray(w2 * h2 * 4);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { const s = ((Y + y) * W + X + x) * 4, t = (y * w2 + x) * 4; d[t] = png.data[s]; d[t + 1] = png.data[s + 1]; d[t + 2] = png.data[s + 2]; d[t + 3] = 255; }
    const q = jsQR(d, w2, h2); if (q) found.add(q.data);
  }
  console.log('PDFQR', f, JSON.stringify([...found]));
}
