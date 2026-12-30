// Looks the website over before it goes out: both languages say the same things in the same places, every link leads
// somewhere, no size of window is too narrow for it, nothing is logged as an error, the stage at the top really plays, and
// everybody begins in their own language.
//   node tools/check.mjs [<the folder of the website>]      about 20 seconds
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve, site as own } from './serve.mjs'

const here = dirname(fileURLToPath(import.meta.url)), site = process.argv[2] ?? own
const PAGES = ['index.html', 'th/index.html']
let bad = 0
const wrong = (t) => { bad++; console.error(`wrong: ${t}`) }

// ---- the files

const text = Object.fromEntries(PAGES.map((p) => [p, readFileSync(join(site, p), 'utf8')]))
const shape = (s) => [...s.replace(/<head>[\s\S]*?<\/head>/, '').matchAll(/<(\w+)([^>]*)>/g)].map(([, tag, rest]) => `${tag} ${rest.match(/class="([^"]*)"/)?.[1] ?? ''} ${rest.match(/id="([^"]*)"/)?.[1] ?? ''}`)
// a heading in Thai is cut into phrases, and a few words are held together; no other difference is meant
const [a, b] = PAGES.map((p) => shape(text[p]).filter((t) => t !== 'span  ' && t !== 'span k '))
a.forEach((t, i) => { if (t !== b[i] && !bad) wrong(`the two languages part at tag ${i}: ${t} and ${b[i]}`) })
if (a.length !== b.length) wrong(`one language has ${a.length} tags, the other ${b.length}`)
const away = new Set()
const said = (s, it) => s.match(it)?.[1]
const home = said(text['index.html'], /rel="canonical" href="([^"]+)"/)
// how large a picture is by its own account
const large = (f) => { const b = readFileSync(f), at = b.indexOf('VP8 '); return at < 0 ? '?' : `${b.readUInt16LE(at + 14) & 0x3fff}x${b.readUInt16LE(at + 16) & 0x3fff}` }
for (const p of PAGES) {
    // English is what opens without a folder, every other language has one
    const lang = p === 'index.html' ? 'en' : dirname(p), own = home + p.replace('index.html', '')
    said(text[p], /<html lang="(\w+)"/) === lang || wrong(`${p} is not in ${lang}`)
    for (const it of [/rel="canonical" href="([^"]+)"/, /property="og:url" content="([^"]+)"/]) said(text[p], it) === own || wrong(`${p} says it is at ${said(text[p], it)}`)
    for (const q of PAGES) text[q].includes(`hreflang="${lang}" href="${own}"`) || wrong(`${q} doesn't know ${own}`)
    for (const [, src, w, h] of text[p].matchAll(/<img (?:class="[^"]*" )?src="([^"]+)" width="(\d+)" height="(\d+)"/g)) {
        const is = large(join(site, dirname(p), src))
        is === `${w}x${h}` || wrong(`${p}: ${src} is ${is}, not ${w}x${h}`)
        src.includes('-th.') === (lang === 'th') || wrong(`${p}: ${src} is in the other language`)
    }
    const s = text[p], ids = new Set([...s.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]))
    for (const [, url] of s.matchAll(/ (?:href|src)="([^"]+)"/g)) {
        if (/^https?:/.test(url)) away.add(url)
        else if (url.startsWith('#')) ids.has(url.slice(1)) || wrong(`${p}: nothing is called ${url}`)
        else {
            const f = join(site, dirname(p), url)
            existsSync(url.endsWith('/') ? join(f, 'index.html') : f) || wrong(`${p}: there is no ${url}`)
        }
    }
    for (const m of s.matchAll(/content="(https:[^"]+\.png)"/g)) existsSync(join(site, m[1].split(home)[1] ?? '?')) || wrong(`${p}: there is no ${m[1]}`)
    for (const m of s.matchAll(/<img (?![^>]*alt="[^"]+")[^>]*>/g)) wrong(`${p}: a picture without words: ${m[0]}`)
}
for (const [, url] of readFileSync(join(site, 'site.css'), 'utf8').matchAll(/url\(([^)]+)\)/g)) existsSync(join(site, url)) || wrong(`site.css: there is no ${url}`)
console.log([...away].sort().join('\n'))

// ---- in a browser

const { server, address: base } = await serve(site)
const look = (page, size, steps) => new Promise((ok) => {
    const shot = join(tmpdir(), `look-${process.pid}-${Math.random()}.png`)
    const p = spawn(process.execPath, [join(here, 'look.mjs'), base + page, shot, size, ...steps])
    let out = ''
    p.stdout.on('data', (d) => { out += d })
    p.stderr.on('data', (d) => { out += `wrong: ${d}` })
    p.on('close', () => { rmSync(shot, { force: true }); out.split('\n').filter((l) => l.startsWith('wrong')).forEach((l) => wrong(`${page} ${size}: ${l.slice(7)}`)); ok(out) })
})
const WHOLE = ['เซ็ตลิสต์', 'อินเทอร์เฟซ', 'มัลติแทร็ก', 'ดาวน์โหลด', 'คีย์บอร์ด', 'โปรเจกต์', 'เอฟเฟกต์', 'เมโทรนอม', 'โฟลเดอร์', 'ออดิโอ', 'มิกเซอร์', 'เฟดเดอร์', 'แทร็ก', 'รีโมต', 'เทมโป', 'โซโล่', 'ทีละ', 'ที\u2060ละ', 'ข้ามท่อน', 'รายละเอียด', 'เบต้า', 'Wi-Fi', 'Wi-\u2060Fi', 'Vamp.Live']
// what sticks out of the page, or is too large for its own place
const fits = `(() => { const w = document.documentElement.clientWidth, l = []
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect()
    if (r.width && (r.right > w + 3 || r.left < -3) && !e.closest('.scene, .band-wide, .track, .skip')) l.push(e.tagName + '.' + e.className + ' ' + Math.round(r.right - w))
    if (e.matches('button, .go, .step, .now, .song, .top nav, .side a') && e.scrollWidth > e.clientWidth + 2) l.push('too long: ' + e.textContent.trim() + ' ' + (e.scrollWidth - e.clientWidth))
  }
  const [wave, clicks] = ['.band svg', '.clicks'].map((s) => document.querySelector(s).getBoundingClientRect().width)
  if (Math.abs(wave - clicks) > 1) l.push('the click is not on the beat: ' + wave + ' ' + clicks)
  // beside the laptop: the words keep clear of its lid, and the app can be played without scrolling
  const lid = document.querySelector('.stage').getBoundingClientRect(), words = Math.max(...[...document.querySelectorAll('.say > *, .get > *')].map((e) => e.getBoundingClientRect().right))
  if (w >= 1020 && words > lid.left - 16) l.push('the words run into the laptop: ' + Math.round(words) + ' ' + Math.round(lid.left))
  if (w >= 1020 && document.querySelector('.play').getBoundingClientRect().bottom + scrollY > innerHeight) l.push('the play key is out of sight')
  // Thai words from English are not in the browser's dictionary, so it cuts them anywhere; a span.k holds one together
  const cut = new Set(), walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) for (const m of walk.currentNode.data.matchAll(/${WHOLE.join('|')}/g)) {
    const r = new Range(); r.setStart(walk.currentNode, m.index); r.setEnd(walk.currentNode, m.index + m[0].length)
    if (new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size > 1) cut.add(m[0])
  }
  if (cut.size) l.push('cut in two: ' + [...cut].join(', '))
  return l.length ? 'wrong: at ' + w + ': ' + l.slice(0, 4).join(', ') : undefined })()`
const sizes = ['320x640', '360x740', '390x844', '639x900', '640x900', '768x1024', '1019x700', '1020x768', '1024x768', '1159x800', '1160x700', '1280x720', '1440x900', '1920x1080', '2560x1080']
const say = (what, test) => `(() => { if (!(${test})) return 'wrong: ' + ${JSON.stringify(what)} + ': ' + JSON.stringify(stage.at) + ' ' + stage.playing })()`
// waits for it rather than for a time: a busy computer starts a song later
const until = (what, test, most) => `(async () => { for (let i = 0; i < ${most / 20}; i++) { if (${test}) return; await new Promise((ok) => setTimeout(ok, 20)) } return 'wrong: ' + ${JSON.stringify(what)} + ', not after ${most} ms: ' + JSON.stringify(stage.at) + ' ' + stage.playing })()`
const tells = (s) => `document.querySelector('.next').textContent === '${s}' && document.querySelector('.guide').textContent === '${s}234'`
const press = (s) => `document.querySelector(${JSON.stringify(s)}).click()`
const step = (n) => `document.querySelectorAll('#stage .step')[${n}].click()`
const heard = '(() => { const a = stage.ctx.createAnalyser(); a.fftSize = 32768; stage.ears.connect(a); window.ear = a })()'
const top = `(() => { const x = new Float32Array(32768); ear.getFloatTimeDomainData(x); return Math.max(...x.map(Math.abs)) })()`
const at = (path, who) => `(() => { const is = location.href.slice(${base.length}); return is === '${path}' ? undefined : 'wrong: ${who} gets /' + is })()`
/** Somebody who was never here: the languages of their browser, their time zone, and the page they get. */
const visit = (who, read, zone, path, asked = '') => [`as ${read} ${zone}`, 'localStorage.clear()', `go ${base}${asked}`, at(path, who)]
const other = [press('.side a[hreflang]'), 'wait 700']
await Promise.all([
    ...PAGES.map((p) => look(p, '1440x900', sizes.flatMap((s) => [`size ${s}`, fits]))),
    look('index.html', '1440x900', [
        say('waits in the first chorus', `!stage.playing && stage.at.sec === 2`),
        step(5), say('a section pressed while nothing plays is gone to at once', 'stage.at.sec === 5 && stage.at.wish === null'),
        `getComputedStyle(document.querySelector('.cue .try')).display !== 'none' ? undefined : 'wrong: nobody is told that this can be played'`,
        step(2), press('.play'), until('plays', `stage.playing && stage.at.sec === 2 && stage.at.beat > 0`, 3000),
        `getComputedStyle(document.querySelector('.cue .try')).display === 'none' ? undefined : 'wrong: what to do first stays when it was done'`,
        heard, 'wait 1000', `${top} > .1 ? undefined : 'wrong: no sound'`, `${top} < 1 ? undefined : 'wrong: too loud'`,
        step(5), say('the bridge is asked for', `stage.at.sec === 2 && stage.at.wish === 5 && ${tells('Bridge')}`),
        until('the last bar comes', 'stage.at.bar === 3 && stage.at.beat === 3', 9000), say('and still tells of the bridge', `stage.at.sec === 2 && stage.at.wish === 5 && ${tells('Bridge')} && document.querySelector('.said').textContent === '4'`),
        until('the bridge comes at the end of the section', 'stage.at.sec !== 2', 2000), say('from its first bar', 'stage.at.sec === 5 && stage.at.wish === null && stage.at.bar === 0'),
        'wait 700', `(() => { const [lamp, c] = [getComputedStyle(document.querySelector('.scene i + i')).backgroundColor, getComputedStyle(document.querySelector('.bridge')).getPropertyValue('--c')]; return lamp.match(/\\d+/g).join(' ') === c.trim() ? undefined : 'wrong: the light of the display is ' + lamp + ', the bridge ' + c })()`,
        press('.loop'), until('the last bar of a loop', 'stage.at.bar === 3', 9000), until('a loop begins again', 'stage.at.bar === 0', 3000), say('a loop stays where it is', 'stage.at.sec === 5 && stage.at.loop && stage.at.to === 5'),
        press('.loop'), press('.ears button:last-child'), press('.lane:nth-child(2)'), 'wait 400',
        say('the audience hears no click', `document.querySelector('#stage').dataset.ears === 'hall'`),
        press('.play'), 'wait 300', say('stops at the start of the bar', `!stage.playing && stage.at.beat === 0 && stage.ctx.state === 'suspended'`),
    ]),
    look('index.html', '1440x900', [
        step(6), press('.play'), until('the last bar before the ending', 'stage.at.bar === 3 && stage.at.beat === 1', 9000), step(3), step(1),
        until('a press in the last bar still counts', 'stage.at.sec === 1', 3000), press('.play'), 'wait 200', step(7), press('.play'), until('the ending', 'stage.at.beat === 1', 3000), 'scrollTo(0, 3000)', 'wait 500',
        `document.querySelector('.mini').hidden ? 'wrong: no way to stop the song from further down' : undefined`,
        until('is over after the ending', '!stage.playing', 6000), say('and waits at the start', 'stage.at.sec === 0 && stage.at.bar === 0'),
        `document.querySelector('.mini').hidden ? undefined : 'wrong: the way to stop stays when nothing plays'`,
    ]),
    look('index.html', '1440x900', [
        ...visit('who reads Thai', 'th-TH,en', 'UTC', 'th/'),
        ...visit('who reads Thai and follows a link to a part of the page', 'th', 'Asia/Bangkok', 'th/?a=1#install', '?a=1#install'),
        ...visit('a computer in Thailand that is in English', 'en-US,en', 'Asia/Bangkok', 'th/'),
        ...visit('English with the country Thailand', 'en-TH', 'UTC', 'th/'),
        ...visit('who reads English and then Thai, elsewhere', 'en-US,th-TH', 'Europe/London', ''),
        ...visit('who reads Japanese in Thailand', 'ja,en', 'Asia/Bangkok', ''),
        ...visit('who reads neither', 'fr-FR', 'Europe/Paris', ''),
        ...other, at('th/index.html', 'who pressed Thai'), 'history.back()', 'wait 700', at('', 'who went back'),
        `go ${base}th/`, `go ${base}`, at('th/', 'who pressed Thai the last time'),
        ...visit('a Thai', 'th-TH', 'Asia/Bangkok', 'th/'), ...other, at('index.html', 'a Thai who pressed English'),
        `go ${base}th/`, `go ${base}`, at('', 'a Thai who pressed English the last time'),
        `before Object.defineProperty(window, 'localStorage', { get() { throw new Error('nothing may be kept') } })`,
        `go ${base}`, at('th/', 'a Thai whose browser keeps nothing'), ...other, at('index.html', 'a Thai whose browser keeps nothing, who pressed English'),
    ]),
])
server.close()
console.log(bad ? `${bad} wrong` : 'all right')
process.exit(bad ? 1 : 0)
