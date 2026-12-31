// Draws the app icon once and writes it as SVG and PNG. Run: node scripts/build-icons.mjs
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'

const OUT = new URL('../web/icons/', import.meta.url)
const SIZE = 512
const SAMPLES = 4
const PNGS = { 'icon-192.png': 192, 'icon-512.png': 512, 'apple-touch-icon.png': 180 }

// Every shape is a rounded rectangle around its center, so both formats draw the same picture.
const SHAPES = [
  { x: 256, y: 256, width: 512, height: 512, radius: 0, color: '#f2efea' },
  { x: 256, y: 404, width: 216, height: 16, radius: 8, color: '#d8d1c2' },
  { x: 256, y: 284, width: 232, height: 236, radius: 58, color: '#2d5a4a' },
  { x: 256, y: 284, width: 208, height: 212, radius: 47, color: '#f8f8f4' },
  { x: 218, y: 350, width: 92, height: 48, radius: 5, angle: -9, color: '#cba878' },
  { x: 296, y: 352, width: 92, height: 48, radius: 5, angle: 11, color: '#93b182' },
  { x: 258, y: 312, width: 92, height: 48, radius: 5, angle: -4, color: '#a3aadd' },
  { x: 256, y: 166, width: 192, height: 26, radius: 13, color: '#2d5a4a' },
  { x: 256, y: 130, width: 156, height: 50, radius: 9, color: '#c9a87d' },
]

const toRgb = (hex) => [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))

function contains({ x, y, width, height, radius, angle = 0 }, pointX, pointY) {
  const turn = (-angle * Math.PI) / 180
  const dx = pointX - x
  const dy = pointY - y
  const localX = Math.abs(dx * Math.cos(turn) - dy * Math.sin(turn)) - width / 2 + radius
  const localY = Math.abs(dx * Math.sin(turn) + dy * Math.cos(turn)) - height / 2 + radius
  return (
    Math.hypot(Math.max(localX, 0), Math.max(localY, 0)) + Math.min(Math.max(localX, localY), 0) <=
    radius
  )
}

const LAYERS = SHAPES.map((shape) => ({ shape, rgb: toRgb(shape.color) })).toReversed()

function drawPixels(size) {
  const pixels = Buffer.alloc(size * size * 3)
  const unit = SIZE / size / SAMPLES
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const sum = [0, 0, 0]
      for (let sample = 0; sample < SAMPLES ** 2; sample += 1) {
        const pointX = (column * SAMPLES + (sample % SAMPLES) + 0.5) * unit
        const pointY = (row * SAMPLES + Math.floor(sample / SAMPLES) + 0.5) * unit
        const { rgb } = LAYERS.find(({ shape }) => contains(shape, pointX, pointY))
        rgb.forEach((value, channel) => {
          sum[channel] += value
        })
      }
      sum.forEach((value, channel) => {
        pixels[(row * size + column) * 3 + channel] = Math.round(value / SAMPLES ** 2)
      })
    }
  }
  return pixels
}

function pngChunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, checksum])
}

/** Opaque RGB, because iOS shows transparent icons on black. */
function encodePng(size) {
  const pixels = drawPixels(size)
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.set([8, 2, 0, 0, 0], 8)
  const rows = Array.from({ length: size }, (_, row) =>
    Buffer.concat([Buffer.from([0]), pixels.subarray(row * size * 3, (row + 1) * size * 3)]),
  )
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

const toSvgRect = ({ x, y, width, height, radius, angle, color }) => {
  const turn = angle ? ` transform="rotate(${angle} ${x} ${y})"` : ''
  return `  <rect x="${x - width / 2}" y="${y - height / 2}" width="${width}" height="${height}" rx="${radius}" fill="${color}"${turn}/>`
}

writeFileSync(
  fileURLToPath(new URL('icon.svg', OUT)),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">\n${SHAPES.map(toSvgRect).join('\n')}\n</svg>\n`,
)
for (const [name, size] of Object.entries(PNGS)) {
  writeFileSync(fileURLToPath(new URL(name, OUT)), encodePng(size))
}
