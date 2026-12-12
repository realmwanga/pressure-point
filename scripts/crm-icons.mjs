// Builds the CRM app icons (navy tile, cream mark, orange bar) into public/crm-icons. Run: node scripts/crm-icons.mjs
import sharp from "sharp";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../src/components/Logo.tsx", import.meta.url), "utf8");
const paths = [...src.matchAll(/"(M[^"]+)"/g)].map((m) => m[1]);
const markSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="200 120 320 340" width="1600" height="1700"><g fill="#ffedd6">${paths.map((d) => `<path d="${d}"/>`).join("")}</g></svg>`;
const mark = await sharp(Buffer.from(markSvg)).png().trim().toBuffer();
const out = new URL("../public/crm-icons/", import.meta.url).pathname;
for (const [name, size, frac] of [["icon-192.png", 192, 0.56], ["icon-512.png", 512, 0.56], ["maskable-512.png", 512, 0.44], ["apple-touch-icon.png", 180, 0.56]]) {
  const m = await sharp(mark).resize({ width: Math.round(size * frac), height: Math.round(size * frac), fit: "inside" }).toBuffer();
  const meta = await sharp(m).metadata();
  const bar = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect x="${size * 0.3}" y="${size * (frac < 0.5 ? 0.74 : 0.8)}" width="${size * 0.4}" height="${size * 0.06}" rx="${size * 0.02}" fill="#f17513"/></svg>`);
  await sharp({ create: { width: size, height: size, channels: 4, background: "#02192b" } })
    .composite([{ input: m, left: Math.round((size - meta.width) / 2), top: Math.round(size * (frac < 0.5 ? 0.22 : 0.14)) }, { input: bar, left: 0, top: 0 }])
    .png().toFile(out + name);
}
console.log("ok");
