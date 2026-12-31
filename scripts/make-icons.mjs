// Draws the app's icons (public/icons). Run `node scripts/make-icons.mjs` after changing the design.
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

/** A receipt with a torn bottom edge, on the yellow of a shelf tag. `scale` leaves room for icons that get cropped to a circle. */
function icon({ radius = 0, scale = 1 }) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <rect width="512" height="512" rx="${radius}" fill="#ffd21f"/>
    <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
      <path d="M160 132 a20 20 0 0 1 20 -20 H332 a20 20 0 0 1 20 20 V400 L336 376 L320 400 L304 376 L288 400 L272 376 L256 400 L240 376 L224 400 L208 376 L192 400 L176 376 L160 400 Z" fill="#ffffff"/>
      <g stroke-linecap="round" stroke-width="18" fill="none">
        <path d="M196 170 H268 M196 216 H252 M196 262 H276" stroke="#a9b2b8"/>
        <path d="M316 170 H316.01 M316 216 H316.01 M316 262 H316.01" stroke="#a9b2b8"/>
        <path d="M196 318 H316" stroke="#12171a" stroke-width="22"/>
      </g>
    </g>
  </svg>`);
}

const files = [
  ["icon-192.png", 192, { radius: 112, scale: 1.15 }],
  ["icon-512.png", 512, { radius: 112, scale: 1.15 }],
  // Android crops these to its own shape; iPhones round the corners themselves.
  ["icon-maskable-512.png", 512, { scale: 0.95 }],
  ["apple-touch-icon.png", 180, { scale: 1.2 }]
];

await mkdir("public/icons", { recursive: true });
for (const [name, size, options] of files) {
  await sharp(icon(options), { density: 144 }).resize(size, size).png({ compressionLevel: 9 }).toFile(`public/icons/${name}`);
}
