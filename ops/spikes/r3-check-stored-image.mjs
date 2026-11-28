// R-3 check (task 7.1): read-only check of stored media files (D-18).
// Usage: node ops/spikes/r3-check-stored-image.mjs <file> [<file> ...]
// Prints format, size, orientation and metadata blocks for each file.
// RESULT: PASS only when every file is webp, at most 1600 px wide, and has
// no EXIF, XMP, IPTC or orientation. ICC presence is reported but does not fail.
import sharp from 'sharp'

const MAX_WIDTH = 1600
const files = process.argv.slice(2)

if (files.length === 0) {
  console.error('Usage: node ops/spikes/r3-check-stored-image.mjs <file> [<file> ...]')
  process.exit(2)
}

const yn = (v) => (v ? 'yes' : 'no')
let failed = false

for (const file of files) {
  console.log(`File: ${file}`)
  try {
    const m = await sharp(file).metadata()
    const problems = []
    if (m.format !== 'webp') problems.push(`format is ${m.format}, expected webp`)
    if (typeof m.width !== 'number' || m.width > MAX_WIDTH) {
      problems.push(`width ${m.width} is above ${MAX_WIDTH}`)
    }
    if (m.exif) problems.push('EXIF present')
    if (m.xmp) problems.push('XMP present')
    if (m.iptc) problems.push('IPTC present')
    if (m.orientation !== undefined) problems.push(`orientation ${m.orientation} present`)

    console.log(`  format:      ${m.format}`)
    console.log(`  width:       ${m.width}`)
    console.log(`  height:      ${m.height}`)
    console.log(`  orientation: ${m.orientation ?? 'none'}`)
    console.log(`  exif:        ${yn(m.exif)}`)
    console.log(`  xmp:         ${yn(m.xmp)}`)
    console.log(`  iptc:        ${yn(m.iptc)}`)
    console.log(`  icc:         ${yn(m.icc)} (reported only, does not fail)`)
    if (problems.length > 0) {
      failed = true
      for (const p of problems) console.log(`  PROBLEM: ${p}`)
    }
  } catch (err) {
    failed = true
    console.log(`  PROBLEM: cannot read file (${err instanceof Error ? err.message : String(err)})`)
  }
}

console.log(failed ? 'RESULT: FAIL' : 'RESULT: PASS')
process.exit(failed ? 1 : 0)
