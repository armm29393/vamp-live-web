// Checks the song on the front page without a browser: how loud each stem gets over the whole song (GAIN in stage.js brings
// that to 0.6), how long the bars take to make, and how loud everything together is.
//   node tools/demo.mjs [<file.wav>]     writes the song too, to listen to
//   node tools/demo.mjs wave             prints the waveform for the picture of what band and audience hear
import { readFileSync, writeFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'

;(0, eval)(readFileSync(new URL('../docs/stage.js', import.meta.url), 'utf8'))
const { RATE, BAR, SONG, STEMS, GAIN, CLICK, bar, tick, plan } = globalThis.stage
const bars = SONG.flatMap((s) => Array.from({ length: s.bars }, (_, i) => plan(s, i)))
const len = Math.ceil((bars.length * BAR + 1.5) * RATE), sum = new Float32Array(len)
const made = new Map()
let slowest = 0, all = 0
const right = STEMS.map((name, k) => {
    const x = new Float32Array(len)
    bars.forEach((p, i) => {
        const id = [k, p.energy, p.chord, p.last].join()
        if (!made.has(id)) {
            const t = performance.now()
            made.set(id, bar(k, p.energy, p.chord, p.last))
            const ms = performance.now() - t
            all += ms
            slowest = Math.max(slowest, ms)
        }
        const at = Math.round(i * BAR * RATE)
        made.get(id).forEach((s, j) => { if (at + j < len) x[at + j] += s })
    })
    const top = x.reduce((m, s) => Math.max(m, Math.abs(s)), 0), g = 0.6 / top
    x.forEach((s, i) => { sum[i] += s * GAIN[k] * 0.34 })
    console.log(`${name.padEnd(8)} ${g.toFixed(4)} ${Math.abs(g / GAIN[k] - 1) < 0.02 ? 'ok' : `now ${GAIN[k]}`}`)
    return g
})
const music = sum.reduce((m, s) => Math.max(m, Math.abs(s)), 0), only = sum.slice()
bars.forEach((p, i) => {
    if (!p.last) for (let b = 0; b < 4; b++) tick(b === 0).forEach((s, j) => { sum[Math.round((i + b / 4) * BAR * RATE) + j] += s * CLICK })
})
console.log(`music ${music.toFixed(2)}, with click ${sum.reduce((m, s) => Math.max(m, Math.abs(s)), 0).toFixed(2)}, ${made.size} bars in ${all.toFixed(0)} ms, the slowest ${slowest.toFixed(0)} ms`)
console.log(`[${right.map((g) => g.toFixed(4)).join(', ')}]`)
if (process.argv[2] === 'wave') {
    // the last bar of the first verse and the first bar of the chorus, 144 lines each, 2 apart in a picture 100 high
    const from = Math.round(7 * BAR * RATE), step = BAR * RATE / 144
    for (const n of [0, 144]) {
        console.log(Array.from({ length: 144 }, (_, i) => {
            let top = 0
            for (let j = Math.round((n + i) * step); j < (n + i + 1) * step; j++) top = Math.max(top, Math.abs(only[from + j]))
            const h = Math.max(1, Math.round(top / music * 48))
            return `M${(n + i) * 2 + 1} ${50 - h}V${50 + h}`
        }).join(''))
    }
} else if (process.argv[2]) {
    const b = Buffer.alloc(44 + len * 2)
    b.write('RIFF'); b.writeUInt32LE(36 + len * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
    b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(len * 2, 40)
    sum.forEach((s, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2))
    writeFileSync(process.argv[2], b)
}
