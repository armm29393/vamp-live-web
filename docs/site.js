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
