// İkonları üretir (bağımlılıksız): node tools/make-icons.js
// Siyah zemin üzerinde iOS yeşili (#30D158) dambıl.
var fs = require('fs'), path = require('path'), zlib = require('zlib');

function crc32(buf) {
  var c, crc = 0xffffffff;
  for (var n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  var len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  var td = Buffer.concat([Buffer.from(type), data]);
  var crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size) {
  var bg = [0x00, 0x00, 0x00], fg = [0x30, 0xd1, 0x58]; // v2: iOS siyah + iOS yeşili
  var s = size / 180;
  function inRect(x, y, x0, y0, x1, y1) { return x >= x0 * s && x < x1 * s && y >= y0 * s && y < y1 * s; }
  function isFg(x, y) {
    return inRect(x, y, 40, 84, 140, 96) ||           // sap
      inRect(x, y, 30, 56, 46, 124) || inRect(x, y, 134, 56, 150, 124) ||  // büyük plakalar
      inRect(x, y, 18, 70, 30, 110) || inRect(x, y, 150, 70, 162, 110);    // küçük plakalar
  }
  var raw = Buffer.alloc((size * 3 + 1) * size);
  for (var y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (var x = 0; x < size; x++) {
      var c = isFg(x, y) ? fg : bg, o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2];
    }
  }
  var ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
var out = path.join(__dirname, '..', 'icons');
[['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]].forEach(function (f) {
  fs.writeFileSync(path.join(out, f[0]), png(f[1]));
  console.log('yazıldı icons/' + f[0]);
});
