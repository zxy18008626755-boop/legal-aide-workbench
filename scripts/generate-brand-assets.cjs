const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const root = path.resolve(__dirname, "..");
const currentDir = path.join(root, "resources", "brand", "current");
const archiveDir = path.join(root, "resources", "brand", "archive");
const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="归序">
  <rect x="8" y="8" width="240" height="240" rx="50" fill="#f3eee6"/>
  <rect x="50" y="50" width="156" height="156" rx="16" fill="#a33b31"/>
  <path d="M78 72H178V100H112V124H178V184H78V150H112" fill="none" stroke="#f8f0e7" stroke-width="18" stroke-linejoin="miter" stroke-linecap="square"/>
</svg>
`;

fs.mkdirSync(currentDir, { recursive: true });
fs.mkdirSync(archiveDir, { recursive: true });
fs.writeFileSync(path.join(archiveDir, "gui-seal.svg"), svg);
fs.writeFileSync(path.join(currentDir, "icon.svg"), svg);

const png512 = renderIconPng(512);
const png256 = renderIconPng(256);
fs.writeFileSync(path.join(currentDir, "icon.png"), png512);
fs.writeFileSync(path.join(currentDir, "icon.ico"), createIco(png256));
console.log("Generated GuiXu SVG, PNG and ICO brand assets.");

function renderIconPng(size) {
  const scale = size / 256;
  const pixels = Buffer.alloc(size * size * 4);
  roundedRect(pixels, size, 8, 8, 240, 240, 50, [243, 238, 230, 255], scale);
  roundedRect(pixels, size, 50, 50, 156, 156, 16, [163, 59, 49, 255], scale);
  const cream = [248, 240, 231, 255];

  for (const [x, y, width, height] of [
    [69, 63, 118, 18],
    [169, 63, 18, 46],
    [103, 91, 84, 18],
    [103, 91, 18, 42],
    [103, 115, 84, 18],
    [169, 115, 18, 78],
    [69, 175, 118, 18],
    [69, 141, 18, 52],
    [69, 141, 52, 18],
  ]) {
    fillRect(pixels, size, x, y, width, height, cream, scale);
  }

  return encodePng(size, size, pixels);
}

function roundedRect(pixels, size, x, y, width, height, radius, color, scale) {
  const left = Math.round(x * scale);
  const top = Math.round(y * scale);
  const scaledWidth = Math.round(width * scale);
  const scaledHeight = Math.round(height * scale);
  const scaledRadius = radius * scale;

  for (let py = top; py < top + scaledHeight; py += 1) {
    for (let px = left; px < left + scaledWidth; px += 1) {
      const cx = Math.max(left + scaledRadius, Math.min(px, left + scaledWidth - scaledRadius));
      const cy = Math.max(top + scaledRadius, Math.min(py, top + scaledHeight - scaledRadius));
      if ((px - cx) ** 2 + (py - cy) ** 2 <= scaledRadius ** 2) {
        setPixel(pixels, size, px, py, color);
      }
    }
  }
}

function fillRect(pixels, size, x, y, width, height, color, scale) {
  for (let py = Math.round(y * scale); py < Math.round((y + height) * scale); py += 1) {
    for (let px = Math.round(x * scale); px < Math.round((x + width) * scale); px += 1) {
      setPixel(pixels, size, px, py, color);
    }
  }
}

function setPixel(pixels, size, x, y, color) {
  const offset = (y * size + x) * 4;
  for (let index = 0; index < 4; index += 1) {
    pixels[offset + index] = color[index];
  }
}

function encodePng(width, height, rgba) {
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 4 + 1);
    rows[row] = 0;
    rgba.copy(rows, row + 1, y * width * 4, (y + 1) * width * 4);
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const name = Buffer.from(type);
  const output = Buffer.alloc(data.length + 12);
  output.writeUInt32BE(data.length, 0);
  name.copy(output, 4);
  data.copy(output, 8);
  output.writeUInt32BE(crc32(Buffer.concat([name, data])), 8 + data.length);
  return output;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createIco(png) {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(png.length, 14);
  header.writeUInt32LE(22, 18);
  return Buffer.concat([header, png]);
}
