// Makes the PNG app icons from public/icons/favicon.svg. Run with: npm run icons
import sharp from 'sharp'
import { readFileSync } from 'node:fs'

const dir = new URL('../public/icons/', import.meta.url)
const svg = readFileSync(new URL('favicon.svg', dir))
const out = (name) => new URL(name, dir).pathname

await sharp(svg).resize(192, 192).png().toFile(out('icon-192.png'))
await sharp(svg).resize(512, 512).png().toFile(out('icon-512.png'))
await sharp(svg).resize(180, 180).png().toFile(out('apple-touch-icon.png'))
// Maskable: heart shrunk into the safe zone so Android-style masks don't cut it.
const inner = await sharp(svg).resize(360, 360).png().toBuffer()
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#f7c6d4' } })
  .composite([{ input: inner, top: 76, left: 76 }]).png().toFile(out('icon-maskable-512.png'))
console.log('Icons written to public/icons/')
