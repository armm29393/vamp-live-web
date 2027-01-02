// What the page does with the song that plays on its stage: the light on the case, and a way to stop it from further down.
// And sending the link to a computer, and the language that somebody pressed.
(() => {
  'use strict'
  const scene = document.querySelector('.scene'), stage = document.getElementById('stage'), mini = document.querySelector('.mini')
  let on = false, seen = true
  const show = () => { mini.hidden = !on || seen }
  addEventListener('stage', ({ detail: { playing, name, look } }) => {
    on = playing
    scene.dataset.look = mini.dataset.look = look
    mini.querySelector('span').textContent = name
    if (playing) stage.classList.add('tried')
    show()
  })
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; show() }).observe(stage)
  mini.onclick = () => window.stage.stop()

  const send = document.querySelector('.send')
  send.onclick = async () => {
    const url = document.querySelector('link[rel=canonical]').href
    try {
      if (navigator.share) return await navigator.share({ title: document.title, url })
      await navigator.clipboard.writeText(url)
      send.textContent = send.dataset.done
    } catch { /* closed without choosing anyone */ }
  }

  // the next visit begins with it: see the top of index.html
  for (const a of document.querySelectorAll('a[hreflang]')) a.addEventListener('click', () => {
    try { localStorage.setItem('vamp-live-language', a.hreflang) } catch { /* nothing may be kept */ }
  })
})()

// the bar at the top takes a ground of its own once the page has moved
const bar = document.querySelector('.top')
const moved = () => bar.classList.toggle('down', scrollY > 8)
addEventListener('scroll', moved, { passive: true })
moved()

// the three layouts: one at a time, chosen with the keys above them
{
  const keys = document.querySelector('.tabs'), all = [...keys.parentElement.querySelectorAll('figure')], tabs = [...keys.children]
  const pick = (n) => tabs.forEach((t, i) => {
    t.setAttribute('aria-selected', i === n)
    t.tabIndex = i === n ? 0 : -1
    all[i].hidden = i !== n
  })
  keys.setAttribute('role', 'tablist')
  tabs.forEach((t, i) => {
    t.setAttribute('role', 'tab')
    t.onclick = () => pick(i)
  })
  keys.onkeydown = (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!by) return
    const n = (tabs.indexOf(e.target) + by + tabs.length) % tabs.length
    pick(n)
    tabs[n].focus()
  }
  pick(0)
  keys.hidden = false
}

// any picture of the app, pressed, fills the window; pressed again, or Escape, and it is gone
{
  const box = document.createElement('dialog'), big = new Image(), close = document.createElement('button')
  box.className = 'large'
  close.type = 'button'
  close.textContent = '×'
  close.setAttribute('aria-label', document.documentElement.lang === 'th' ? 'ปิด' : 'Close')
  box.append(close, big)
  document.body.append(box)
  box.onclick = () => box.close()
  for (const img of document.querySelectorAll('.shot img, .band-wide img, .phones img')) {
    const open = () => {
      big.src = img.currentSrc || img.src
      big.alt = img.alt
      big.className = img.width > img.height ? 'wide' : ''
      box.showModal()
      box.scrollTo(0, 0)
    }
    img.classList.add('zoom')
    img.tabIndex = 0
    img.setAttribute('role', 'button')
    img.onclick = open
    img.onkeydown = (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      open()
    }
  }
}
