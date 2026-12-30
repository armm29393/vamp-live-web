// Opens a page in a hidden Chrome, for trying the website and for pictures of the phone's page. Needs Node 22 or later.
//   node tools/look.mjs <address> <picture.png> [<width>x<height>[@<density>]] [<steps in JavaScript>…]
// Every step runs in the page after the one before it. "wait 500" waits, "size 390x844" makes the window that large, "shot
// <file>" takes a picture in between, "full" has the last picture show the whole page, "go <address>" opens another page and
// "before <JavaScript>" runs in every page from then on, ahead of its own. What the page logs as an error is printed, and ends
// this with 1.
// Whoever looks reads English and is far from Thailand, wherever this computer is, since the website takes Thais to its Thai
// page. "as th-TH,en Asia/Bangkok" is somebody else from then on: the languages of their browser, and their time zone.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [address, picture, size = '1440x900', ...steps] = process.argv.slice(2)
const [, w, h, d] = size.match(/^(\d+)x(\d+)(?:@([\d.]+))?$/) ?? []
if (!picture || !w) {
    console.error('look.mjs <address> <picture.png> [<width>x<height>[@<density>]] [<steps>…]')
    process.exit(2)
}
const home = mkdtempSync(join(tmpdir(), 'look-'))
// a page that is gone back to is loaded anew, as on a phone that is short of memory
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--hide-scrollbars', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--disable-extensions', '--disable-features=BackForwardCache', 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

let bad = 0
try {
    const root = await new Promise((ok, no) => {
        let said = ''
        chrome.stderr.on('data', (b) => {
            said += b
            const m = said.match(/ws:\/\/\S+/)
            if (m) ok(m[0])
        })
        chrome.on('exit', () => no(new Error('Chrome ended')))
        setTimeout(() => no(new Error('Chrome does not answer')), 15000)
    })
    const pages = await (await fetch(`http://${new URL(root).host}/json`)).json()
    const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl)
    await new Promise((ok) => ws.addEventListener('open', ok))
    let n = 0
    const asked = new Map(), heard = new Map()
    ws.addEventListener('message', (e) => {
        const m = JSON.parse(e.data)
        if (m.id) return asked.get(m.id)?.(m)
        heard.get(m.method)?.()
        if (m.method === 'Runtime.exceptionThrown') tell(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)
        if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') tell(m.params.args.map((a) => a.value ?? a.description).join(' '))
        if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') tell(`${m.params.entry.text} ${m.params.entry.url ?? ''}`)
    })
    const tell = (t) => { bad++; console.error(`page: ${t}`) }
    const send = (method, params = {}) => new Promise((ok, no) => {
        asked.set(++n, (m) => (m.error ? no(new Error(`${method}: ${m.error.message}`)) : ok(m.result)))
        ws.send(JSON.stringify({ id: n, method, params }))
    })
    const shot = async (file, whole) => {
        const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: whole })
        writeFileSync(file, Buffer.from(r.data, 'base64'))
    }
    await Promise.all(['Page.enable', 'Runtime.enable', 'Log.enable'].map((m) => send(m)))
    const measure = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: +(d ?? 1), mobile: width < 700 })
    await measure(+w, +h)
    // as narrow as a phone is a phone
    const userAgent = +w < 700 ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
        : (await send('Runtime.evaluate', { expression: 'navigator.userAgent', returnByValue: true })).result.value
    const be = (acceptLanguage, timezoneId) => Promise.all([send('Emulation.setUserAgentOverride', { userAgent, acceptLanguage }), send('Emulation.setTimezoneOverride', { timezoneId })])
    const go = async (url) => {
        const there = new Promise((ok) => heard.set('Page.loadEventFired', ok))
        await send('Page.navigate', { url })
        await there
        await wait(400)
    }
    await be('en-US,en', 'UTC')
    await go(address)
    let whole = false
    for (const s of steps) {
        const [word, rest] = s.split(/\s+(.*)/s)
        if (word === 'wait') await wait(+rest)
        else if (word === 'shot') await shot(rest, false)
        else if (word === 'full') whole = true
        else if (word === 'go') await go(rest)
        else if (word === 'as') await be(...rest.split(' '))
        else if (word === 'before') await send('Page.addScriptToEvaluateOnNewDocument', { source: rest })
        else if (word === 'size') await measure(...rest.split('x').map(Number)).then(() => wait(250))
        else if (word === 'media') await send('Emulation.setEmulatedMedia', { features: rest.split(',').map((f) => ({ name: f.split('=')[0], value: f.split('=')[1] })) })
        else if (word === 'key') {
            for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: rest, code: rest, text: rest === 'Enter' ? '\r' : undefined, windowsVirtualKeyCode: { Tab: 9, Enter: 13 }[rest] })
        } else {
            const r = await send('Runtime.evaluate', { expression: s, awaitPromise: true, returnByValue: true, userGesture: true })
            if (r.exceptionDetails) tell(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
            else if (r.result.value !== undefined) console.log(typeof r.result.value === 'string' ? r.result.value : JSON.stringify(r.result.value))
        }
    }
    if (whole) {
        // as tall as the page, so that what only comes into sight by scrolling is there too
        const { result } = await send('Runtime.evaluate', { expression: 'document.documentElement.scrollHeight', returnByValue: true })
        await measure(+w, result.value)
        await wait(400)
    }
    await shot(picture, false)
    ws.close()
} catch (e) {
    bad++
    console.error(e.message)
} finally {
    chrome.kill()
    await wait(300)
    rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
process.exit(bad ? 1 : 0)
