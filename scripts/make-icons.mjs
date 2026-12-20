// Renders the Supadeck mark to the SVG and PNG icons in public/. Run with `npm run icons`.
import { writeFileSync } from 'node:fs'
import sharp from 'sharp'

const ACCENT = '#2e4bda'

// `inset` shrinks the plates towards the centre for maskable icons (safe zone is the inner 80%).
function mark({ rounded = true, inset = 0 } = {}) {
  const s = 1 - inset
  const t = (v) => 16 + (v - 16) * s
  const w = (v) => v * s
  const plate = (x, y, width, opacity) =>
    `<rect x="${t(x)}" y="${t(y)}" width="${w(width)}" height="${w(4)}" rx="${w(2)}" fill="#fff" opacity="${opacity}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="${rounded ? 8 : 0}" fill="${ACCENT}"/>
  ${plate(7, 8, 14, 0.55)}
  ${plate(9, 14, 16, 0.8)}
  ${plate(11, 20, 14, 1)}
</svg>
`
}

writeFileSync('public/favicon.svg', mark())

const png = (svg, size, file) =>
  sharp(Buffer.from(svg), { density: (72 * size) / 32 }).resize(size, size).png().toFile(`public/${file}`)

await png(mark(), 192, 'pwa-192.png')
await png(mark(), 512, 'pwa-512.png')
await png(mark({ rounded: false, inset: 0.25 }), 512, 'pwa-maskable-512.png')
await png(mark({ rounded: false }), 180, 'apple-touch-icon.png')
console.log('icons written to public/')
