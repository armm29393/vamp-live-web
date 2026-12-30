// The stage on the front page: a small copy of the app's "Stage lights" screen that really plays.
// The song is the app's own practice song "First Light", made here note by note the way the app makes it (src/sound/synth.rs),
// with sections of four bars so that nobody waits long. Nothing is loaded and nothing sounds until play is pressed.
(() => {
  'use strict'
  const TAU = Math.PI * 2, RATE = 32000, BPM = 124, BEAT = 60 / BPM, BAR = BEAT * 4, KEY = 2
  const CHORDS = [[0, 7, 9, 5], [5, 0, 7, 9]]
  // name, colour, bars, how much the band plays (1 to 3), which of the two rows of chords
  const SONG = [
    ['Intro', 'intro', 4, 1, 0], ['Verse 1', 'verse', 4, 2, 0], ['Chorus 1', 'chorus', 4, 3, 1], ['Verse 2', 'verse', 4, 2, 0],
    ['Chorus 2', 'chorus', 4, 3, 1], ['Bridge', 'bridge', 4, 1, 0], ['Chorus 3', 'chorus', 4, 3, 1], ['Ending', 'ending', 2, 1, 0],
  ].map(([name, look, bars, energy, row]) => ({ name, look, bars, energy, row }))
  const STEMS = ['Drums', 'Loop', 'Bass', 'Piano', 'EG', 'Strings']
  // brings the loudest place of each stem to 0.6, as in the app
  const GAIN = [0.38, 1.285, 0.355, 0.337, 0.87, 0.4645]
  // and the click, heard over the band without hurting
  const CLICK = 0.3

  // ---- the band

  const noise = (seed) => () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 2147483648 - 1 }
  function note(out, t, len, midi, amp, kind) {
    const f = 440 * 2 ** ((midi - 69) / 12), a = Math.floor(t * RATE), n = Math.min(Math.floor((len + 0.25) * RATE), out.length - a)
    const { sin, exp } = Math
    for (let i = 0; i < n; i++) {
      const x = i / RATE, rel = x > len ? 1 - (x - len) / 0.25 : 1, p = TAU * ((f * x) % 1)
      let s
      if (kind === 0) s = (sin(p) + 0.4 * sin(2 * p) + 0.15 * sin(3 * p)) * exp(-x * 1.6) * Math.min(x / 0.005, 1)
      else if (kind === 1) s = (sin(p) + 0.45 * sin(2 * p) * exp(-x * 3) + 0.2 * sin(4 * p) * exp(-x * 6)) * exp(-x * 1.9) * Math.min(x / 0.003, 1)
      else if (kind === 2) s = sin(p + 1.8 * sin(2 * p) * exp(-x * 9)) * exp(-x * 3.4) * Math.min(x / 0.002, 1)
      else {
        const q = TAU * f * (1 + 0.004 * sin(TAU * 5.1 * x)) * x, r = TAU * f * 1.004 * x
        s = (sin(q) + 0.5 * sin(2 * q) + 0.25 * sin(3 * r) + sin(r)) * 0.5 * Math.min(x / 0.35, 1)
      }
      out[a + i] += s * amp * rel
    }
  }
  function hit(out, t, kind, amp) {
    const a = Math.floor(t * RATE), n = Math.min(Math.floor([0.28, 0.2, 0.05, 1.3, 0.09][kind] * RATE), out.length - a), rnd = noise(0xace1 + a)
    const { sin, exp } = Math
    let lp = 0, prev = 0
    for (let i = 0; i < n; i++) {
      const x = i / RATE, w = rnd(), hp = w - prev
      prev = w
      lp += (w - lp) * 0.35
      out[a + i] += amp * (kind === 0 ? sin(TAU * (48 * x + 3.2 * (1 - exp(-x * 32)))) * exp(-x * 11) * 1.2
        : kind === 1 ? (sin(TAU * 190 * x) * 0.5 * exp(-x * 22) + lp * 1.1 * exp(-x * 17)) * 0.9
        : kind === 2 ? hp * 0.35 * exp(-x * 90)
        : kind === 3 ? hp * 0.35 * exp(-x * 3.2) : lp * 0.8 * exp(-x * 50))
    }
  }
  /** One bar of one stem, with what still rings after it. */
  function bar(stem, energy, chord, last) {
    const out = new Float32Array(Math.ceil((BAR + 1.35) * RATE)), at = (s) => s * BAR / 16
    const third = [2, 4, 9].includes(chord % 12) ? 3 : 4, r = (KEY + chord) % 12, low = 60 + r - (r > 7 ? 12 : 0)
    if (stem === 0) {
      if (last) { hit(out, 0, 0, 1); hit(out, 0, 3, 0.7); return out }
      for (const s of { 3: [0, 6, 8, 14], 2: [0, 8, 10], 1: [0] }[energy]) hit(out, at(s), 0, 1)
      if (energy > 1) for (const s of [4, 12]) hit(out, at(s), 1, 0.9)
      for (let s = 0; s < 16; s += energy === 1 ? 4 : 2) hit(out, at(s), 2, s % 4 ? 0.55 : 0.9)
    } else if (stem === 1) {
      if (!last && energy > 1) for (let s = 0; s < 16; s++) hit(out, at(s), 4, [0.9, 0.25, 0.5, 0.35][s % 4] * (energy === 3 ? 1 : 0.6))
    } else if (stem === 2) {
      const b = 36 + r - (r > 6 ? 12 : 0)
      if (last || energy === 1) note(out, 0, BAR * 0.9, b, 0.9, 0)
      else for (let s = 0; s < 16; s += energy === 3 ? 2 : 4) note(out, at(s), at(1.7), s + 2 >= 16 ? b + 7 : b, 0.9, 0)
    } else if (stem === 3) {
      for (const s of last || energy === 1 ? [0] : [0, 6, 12]) for (const v of [0, third, 7, 12]) note(out, at(s), last ? BAR : at(4), low + v, 0.35, 1)
    } else if (stem === 4) {
      const c = 64 + (r + 8) % 12 - 8
      if (energy > 1 && !last) [0, 7, 12, 7, 12 + third, 12, 7, 12].forEach((v, k) => note(out, at(k * 2), at(1.8), c + v, energy === 3 ? 0.5 : 0.3, 2))
    } else if (energy !== 2 || last) for (const v of [0, 7, 12 + third]) note(out, 0, BAR * 0.95, low + v, 0.4, 3)
    return out
  }
  /** The app's click as a new computer has it: two plain beeps, the higher one on the one. Their loudness is given every 4 ms. */
  function tick(one) {
    const [f, fade] = one ? [1336, [1, 0.925, 0.828, 0.681, 0.526, 0.418, 0.31, 0.204, 0.165, 0.149, 0.084, 0.027, 0]]
      : [1000, [0.982, 0.922, 0.826, 0.718, 0.599, 0.474, 0.349, 0.235, 0.14, 0.07, 0.018, 0.002, 0]]
    return Float32Array.from({ length: Math.floor(0.048 * RATE) }, (_, i) => {
      const t = i / RATE, at = t / 0.004, k = Math.min(Math.floor(at), 11)
      return Math.sin(TAU * f * t) * (fade[k] + (fade[k + 1] - fade[k]) * (at - k)) * Math.min(t / 0.0002, 1) * 0.9
    })
  }
  /** What the band plays in one bar of a section. */
  const plan = (sec, i) => (sec.look === 'ending' && i === sec.bars - 1 ? { energy: 1, chord: 0, last: true } : { energy: sec.energy, chord: CHORDS[sec.row][i % 4], last: false })

  // without a page there is only the song, for measuring it
  if (typeof document === 'undefined') {
    globalThis.stage = { RATE, BAR, SONG, STEMS, GAIN, CLICK, bar, tick, plan }
    return
  }
  const root = document.getElementById('stage')
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!root || !Ctx) return

  // ---- the player: bars are given to the sound card a moment ahead, so that a busy page never makes it stumble

  const T = document.documentElement.lang === 'en'
    ? { play: 'Play', stop: 'Stop', again: (s) => `${s} again`, end: 'End of song', now: (s) => `${s}, playing now`, next: (s) => `${s}, comes next`, left: (n) => (n === 1 ? 'last bar' : `${n} bars left`), loop: 'repeats until you say otherwise' }
    : { play: 'เล่น', stop: 'หยุด', again: (s) => `วน ${s}`, end: 'จบเพลง', now: (s) => `${s} กำลังเล่น`, next: (s) => `${s} มาต่อจากนี้`, left: (n) => (n === 1 ? 'ห้องสุดท้าย' : `อีก ${n} ห้อง`), loop: 'วนจนกว่าจะสั่งใหม่' }
  const START = 2
  let ctx, music, clicks, all, stems = [], ears = [], timer = 0, frame = 0
  let playing = false, at = { sec: START, bar: 0, beat: 0 }, queued = null, loop = false, band = true
  /** the bars already given to the sound card, with when they sound */
  let given = [], write = null
  const muted = new Set(), made = new Map(), sounding = new Set()

  function sound(name, make) {
    if (!made.has(name)) {
      const x = make(), b = ctx.createBuffer(1, x.length, RATE)
      b.copyToChannel(x, 0)
      made.set(name, b)
    }
    return made.get(name)
  }
  const stemOf = (k, p) => sound(`${k} ${p.energy} ${p.chord} ${p.last}`, () => bar(k, p.energy, p.chord, p.last))
  function open() {
    ctx = new Ctx({ latencyHint: 'interactive' })
    all = ctx.createGain()
    // only there in case a phone's speaker adds up more than it can take
    const guard = ctx.createDynamicsCompressor()
    guard.threshold.value = -6
    guard.ratio.value = 12
    all.connect(guard).connect(ctx.destination)
    music = ctx.createGain()
    music.gain.value = 0.34
    music.connect(all)
    clicks = ctx.createGain()
    clicks.gain.value = band ? CLICK : 0
    clicks.connect(all)
    const lane = (to, gain) => {
      const g = ctx.createGain(), ear = ctx.createAnalyser()
      g.gain.value = gain
      ear.fftSize = 512
      g.connect(to)
      g.connect(ear)
      return [g, ear]
    }
    for (const [i] of STEMS.entries()) [stems[i], ears[i + 1]] = lane(music, muted.has(i + 1) ? 0 : GAIN[i])
    const c = lane(clicks, muted.has(0) ? 0 : 1)
    stems.click = c[0]
    ears[0] = c[1]
  }
  function put(buffer, to, when) {
    const s = ctx.createBufferSource()
    s.buffer = buffer
    s.connect(to)
    s.start(when)
    sounding.add(s)
    s.onended = () => sounding.delete(s)
  }
  /** Where the song goes when this section is over: null is the end. */
  const following = (sec) => (queued !== null ? queued : loop ? sec : sec + 1 < SONG.length ? sec + 1 : null)
  function give() {
    const ahead = document.hidden ? 2.6 : 0.22
    while (write && write.when < ctx.currentTime + ahead) {
      // late by more than a moment: go on from here rather than squeeze it in
      if (write.when < ctx.currentTime) write.when = ctx.currentTime + 0.03
      // a section is over: what follows is settled as late as this, so a press in its last bar still counts
      if (write.bar >= SONG[write.sec].bars) {
        const to = following(write.sec)
        if (to === null) {
          given.push({ over: true, when: write.when })
          write = null
          break
        }
        write = { sec: to, bar: 0, when: write.when, asked: queued !== null }
        if (write.asked) { queued = null; loop = false }
      }
      const sec = SONG[write.sec], p = plan(sec, write.bar), when = write.when
      STEMS.forEach((_, k) => put(stemOf(k, p), stems[k], when))
      if (!p.last) for (let b = 0; b < 4; b++) put(sound(`tick ${b === 0}`, () => tick(b === 0)), stems.click, when + b * BEAT)
      given.push(write)
      write = { sec: write.sec, bar: write.bar + 1, when: when + BAR }
    }
    prepare()
  }
  /** Makes the bars that may come next while nothing else is going on, one stem at a time. */
  let todo = null, idle = 0
  const later = window.requestIdleCallback || ((f) => setTimeout(() => f({ timeRemaining: () => 8 }), 30))
  function prepare() {
    if (idle || !ctx) return
    todo ??= [...SONG.slice(START), ...SONG.slice(0, START)].flatMap((s) => Array.from({ length: s.bars }, (_, i) => plan(s, i)))
    idle = later(function work(t) {
      idle = 0
      do {
        const p = todo[0], k = p && STEMS.findIndex((_, i) => !made.has(`${i} ${p.energy} ${p.chord} ${p.last}`))
        if (!p) return
        if (k < 0) { todo.shift(); continue }
        stemOf(k, p)
      } while (t.timeRemaining() > 12)
      prepare()
    })
  }

  function play() {
    if (!ctx) open()
    ctx.resume()
    playing = true
    all.gain.cancelScheduledValues(0)
    all.gain.setValueAtTime(1, ctx.currentTime)
    // what the first bar needs is made before its time is set
    const p = plan(SONG[at.sec], at.bar)
    STEMS.forEach((_, k) => stemOf(k, p))
    write = { sec: at.sec, bar: at.bar, when: ctx.currentTime + 0.08 }
    given = []
    at.beat = 0
    give()
    clearInterval(timer)
    timer = setInterval(give, 40)
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(look)
    draw()
  }
  /** Stops and waits at the start of the bar, so that play pressed on a one is in time. */
  function stop() {
    playing = false
    clearInterval(timer)
    cancelAnimationFrame(frame)
    write = null
    given = []
    at.beat = 0
    if (ctx) {
      all.gain.setTargetAtTime(0, ctx.currentTime, 0.012)
      for (const s of sounding) s.stop(ctx.currentTime + 0.08)
      setTimeout(() => { if (!playing) ctx.suspend() }, 150)
    }
    levels(true)
    draw()
  }
  function go(i) {
    if (playing) queued = queued === i || (queued === null && i === following(at.sec) && !loop) ? null : i
    else {
      at = { sec: i, bar: 0, beat: 0 }
      queued = null
    }
    draw()
  }

  // ---- the picture

  const $ = (s) => root.querySelector(s), name = $('.now'), left = $('.left'), cells = $('.beats'), next = $('.next'), rule = $('.rule'), guide = $('.guide')
  const key = $('.play'), again = $('.loop'), lanes = [...root.querySelectorAll('.lane')], bars = lanes.map((l) => l.querySelector('i')), views = [...root.querySelectorAll('.ears button')]
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const steps = SONG.map((s, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = `step ${s.look}`
    b.style.flexGrow = s.bars
    b.textContent = s.name
    b.onclick = () => go(i)
    rule.append(b)
    return b
  })
  const head = document.createElement('i')
  rule.append(head)
  let drawn = '', shown = -1

  /** The section that is heard after this one, and the one that was asked for. */
  function ahead() {
    const g = given.slice(1).find((g) => g.over || g.bar === 0)
    return { to: g ? g.sec ?? null : following(at.sec), wish: queued ?? (g?.asked ? g.sec : null) }
  }
  function draw() {
    const sec = SONG[at.sec], i = at.bar * 4 + at.beat, bars = sec.bars - at.bar, { to, wish } = ahead(), again_ = to === at.sec
    const what = [at.sec, i, to, wish, loop, playing, band].join()
    if (what === drawn) return
    drawn = what
    root.dataset.on = playing
    if (shown !== at.sec) {
      shown = at.sec
      root.dataset.look = sec.look
      name.textContent = sec.name
      cells.replaceChildren(...Array.from({ length: sec.bars }, () => {
        const b = document.createElement('span')
        b.append(...Array.from({ length: 4 }, () => document.createElement('i')))
        return b
      }))
    }
    cells.querySelectorAll('i').forEach((c, k) => { c.className = k < i ? 'gone' : k === i ? 'on' : '' })
    left.textContent = loop && queued === null ? '∞' : bars
    left.classList.toggle('soon', bars <= 4)
    left.setAttribute('aria-label', loop && queued === null ? T.loop : T.left(bars))
    next.className = `next ${to === null ? 'none' : SONG[to].look}`
    next.textContent = to === null ? T.end : again_ ? T.again(SONG[to].name) : SONG[to].name
    next.style.setProperty('--lit', to === null ? 0 : playing && bars <= 4 ? 0.32 + (4 - bars + at.beat / 4) * 0.035 : 0.24)
    steps.forEach((b, k) => {
      b.dataset.at = k === at.sec ? 'now' : k < at.sec ? 'past' : 'later'
      b.classList.toggle('queued', k === wish)
      b.setAttribute('aria-label', k === at.sec ? T.now(SONG[k].name) : k === to ? T.next(SONG[k].name) : SONG[k].name)
      if (k === at.sec) b.setAttribute('aria-current', 'true')
      else b.removeAttribute('aria-current')
    })
    const box = steps[at.sec]
    head.style.transform = `translateX(${box.offsetLeft + box.offsetWidth * i / (sec.bars * 4)}px)`
    key.setAttribute('aria-label', playing ? T.stop : T.play)
    again.setAttribute('aria-pressed', loop)
    // what the guide says in the last bar: what comes, then the counts
    const says = to === null ? [] : [SONG[to].name, '2', '3', '4']
    guide.replaceChildren(...says.map((w, k) => {
      const s = document.createElement('span')
      s.textContent = w
      s.className = playing && bars === 1 && k === at.beat ? 'said' : ''
      return s
    }))
    dispatchEvent(new CustomEvent('stage', { detail: { playing, name: sec.name, look: sec.look } }))
  }
  /** Follows what is heard now, not what was given ahead. */
  function look() {
    if (!playing) return
    const t = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0)
    while (given.length > 1 && given[1].when <= t) given.shift()
    const g = given[0]
    if (g?.over && g.when <= t) {
      at = { sec: 0, bar: 0, beat: 0 }
      stop()
      return
    }
    if (g && !g.over) at = { sec: g.sec, bar: g.bar, beat: Math.max(0, Math.min(3, Math.floor((t - g.when) / BEAT + 0.02))) }
    draw()
    if (!calm.matches) levels(false)
    frame = requestAnimationFrame(look)
  }
  const seen = lanes.map(() => 0), wave = new Float32Array(512)
  function levels(off) {
    lanes.forEach((_, i) => {
      let top = 0
      if (!off && ears[i]) {
        ears[i].getFloatTimeDomainData(wave)
        for (const x of wave) top = Math.max(top, Math.abs(x))
        if (i === 0 && !band) top = 0
      }
      const db = top > 0.001 ? Math.max(0, 1 + 20 * Math.log10(top / 0.7) / 40) : 0
      seen[i] = off ? 0 : Math.max(Math.min(db, 1), seen[i] - 0.03)
      bars[i].style.transform = `scaleY(${seen[i].toFixed(3)})`
    })
  }

  key.onclick = () => (playing ? stop() : play())
  $('.back').onclick = () => {
    const on = playing
    if (on) stop()
    at = { sec: 0, bar: 0, beat: 0 }
    queued = null
    if (on) play()
    else draw()
  }
  again.onclick = () => { loop = !loop; if (loop) queued = null; draw() }
  next.onclick = () => { const { to } = ahead(); if (to !== null && to !== at.sec) go(to) }
  lanes.forEach((l, i) => {
    l.onclick = () => {
      const off = !muted.has(i)
      if (off) muted.add(i)
      else muted.delete(i)
      l.setAttribute('aria-pressed', off)
      const g = i ? stems[i - 1] : stems.click
      g?.gain.setTargetAtTime(off ? 0 : i ? GAIN[i - 1] : 1, ctx.currentTime, 0.01)
    }
  })
  views.forEach((v, i) => {
    v.onclick = () => {
      band = i === 0
      views.forEach((w, k) => w.setAttribute('aria-pressed', k === i))
      root.dataset.ears = band ? 'band' : 'hall'
      clicks?.gain.setTargetAtTime(band ? CLICK : 0, ctx.currentTime, 0.01)
      draw()
    }
  })
  addEventListener('resize', () => { drawn = ''; draw() })
  document.fonts?.ready.then(() => { drawn = ''; draw() })
  // on a phone the sound may be taken away for a call: then the page says so instead of pretending
  document.addEventListener('visibilitychange', () => { if (playing) { give(); if (ctx.state !== 'running') ctx.resume() } })
  window.stage = { stop, get playing() { return playing }, get at() { return { ...at, ...ahead(), loop } }, get ctx() { return ctx }, get ears() { return all } }
  root.classList.add('live')
  draw()
})()
