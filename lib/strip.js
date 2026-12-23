// Renders the seven-day status history as a PNG data URI.
//
// The panel's text nodes cap coloured spans at 32 and a block glyph is a full em
// wide, so 56 cells cannot be drawn as text on a phone. A bitmap has neither
// limit, and it keeps the exact shades the status page uses instead of the
// contrast-corrected text colours.
import zlib from 'node:zlib'

export const STRIP_COLORS = {
  operational: [0x3d, 0xd6, 0x8c],
  degraded: [0xf5, 0xa6, 0x23],
  outage: [0xf2, 0x55, 0x55],
  unknown: [0x9a, 0xa0, 0xaa],
}

// 56 cells of 3 hours. Gaps stay transparent so the card background shows through
// and the strip reads correctly in both light and dark themes.
const CELL_W = 10
const GAP_W = 3
const DAY_GAP_W = 7
const HEIGHT = 56
const CELLS_PER_DAY = 8

const CRC_TABLE = (() => {
  const table = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c
  }
  return table
})()

function crc32(buffer) {
  let crc = -1
  for (let i = 0; i < buffer.length; i++) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ -1) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // truecolour with alpha
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0 // no filter
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// Left edge of every cell. A wider gap opens at each 24-hour boundary so the
// seven days stay readable without drawing labels.
function cellOffsets(count) {
  const offsets = []
  let x = 0
  for (let i = 0; i < count; i++) {
    if (i > 0) x += i % CELLS_PER_DAY === 0 ? DAY_GAP_W : GAP_W
    offsets.push(x)
    x += CELL_W
  }
  return offsets
}

function totalWidth(count) {
  if (count <= 0) return 0
  const offsets = cellOffsets(count)
  return offsets[offsets.length - 1] + CELL_W
}

/**
 * @param {string[]} states one entry per bucket, oldest first
 * @returns {string} PNG data URI
 */
export function stripPng(states) {
  const offsets = cellOffsets(states.length)
  const width = totalWidth(states.length)
  if (width <= 0) return ''
  const rgba = Buffer.alloc(width * HEIGHT * 4) // starts fully transparent
  for (let i = 0; i < states.length; i++) {
    const [r, g, b] = STRIP_COLORS[states[i]] ?? STRIP_COLORS.unknown
    const x0 = offsets[i]
    for (let y = 0; y < HEIGHT; y++) {
      let offset = (y * width + x0) * 4
      for (let c = 0; c < CELL_W; c++) {
        rgba[offset] = r
        rgba[offset + 1] = g
        rgba[offset + 2] = b
        rgba[offset + 3] = 255
        offset += 4
      }
    }
  }
  return `data:image/png;base64,${encodePng(width, HEIGHT, rgba).toString('base64')}`
}

export function stripSize(states) {
  return { width: totalWidth(states.length), height: HEIGHT }
}

// The encoder runs on every refresh; skip it when the history has not changed.
const cache = new Map()

export function stripPngCached(states) {
  const key = states.join('')
  const hit = cache.get(key)
  if (hit) return hit
  const png = stripPng(states)
  if (cache.size > 8) cache.clear()
  cache.set(key, png)
  return png
}
