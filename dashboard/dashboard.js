(() => {
  const $ = (selector, root=document) => root.querySelector(selector)
  const $$ = (selector, root=document) => [...root.querySelectorAll(selector)]
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const side = $('.side'), sideBody = $('.side-body'), burger = $('.burger'), scrim = $('.scrim'), menu = $('.export')
  function syncSideCue() {
    if (!sideBody) return
    sideBody.dataset.more = String(sideBody.scrollHeight - sideBody.scrollTop - sideBody.clientHeight > 4)
  }
  function keepActiveVisible() {
    const current = $('.nav a.on', side)
    if (!sideBody || !current || !sideBody.clientHeight) return
    const box = sideBody.getBoundingClientRect(), item = current.getBoundingClientRect()
    if (item.top < box.top + 8) sideBody.scrollTop -= (box.top + 8 - item.top)
    else if (item.bottom > box.bottom - 24) sideBody.scrollTop += (item.bottom - box.bottom + 24)
    syncSideCue()
  }
  if (sideBody) {
    sideBody.addEventListener('scroll', syncSideCue, { passive: true })
    window.addEventListener('resize', syncSideCue, { passive: true })
    keepActiveVisible()
    syncSideCue()
  }
  function drawer(open) {
    side.classList.toggle('open',open)
    scrim.classList.toggle('open',open)
    burger.setAttribute('aria-expanded',String(open))
    $('.main').inert = $('.topbar').inert = open
    document.body.classList.toggle('locked',open)
    if(open) { keepActiveVisible(); $('.close').focus({ preventScroll: true }) }
    else if(burger.offsetWidth) burger.focus({ preventScroll: true })
  }
  burger.onclick = () => drawer(true)
  scrim.onclick = $('.close').onclick = () => drawer(false)
  matchMedia('(max-width: 860px)').addEventListener('change',()=>drawer(false))
  document.addEventListener('click',e=>{ if(!menu.contains(e.target)||e.target.closest('.menu a')) menu.open=false })
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape') {
      if(menu.open){ menu.open=false; $('summary',menu).focus() }
      if(side.classList.contains('open')) drawer(false)
    }
    if(e.key==='Tab'&&side.classList.contains('open')){
      const links=$$('a,button',side), first=links[0], last=links.at(-1)
      if(e.shiftKey && document.activeElement===first){ e.preventDefault(); last.focus() }
      else if(!e.shiftKey && document.activeElement===last){ e.preventDefault(); first.focus() }
    }
  })
  const number=$('#bignum')
  if(number) {
    const start = performance.now()
    const base = Number(number.dataset.v)
    const rate = Number(number.dataset.rate)
    const refreshMs = 1000
    let timer, lastPaint, previous = ''
    function paint(animate = false) {
      const now = performance.now()
      const elapsed = (now - start) / 1000
      const digits = Math.floor(base + elapsed * rate).toLocaleString('en-US')
      // Rebuild only on first paint or when the number gains a digit.
      if (previous.length !== digits.length) {
        number.replaceChildren(...Array.from(digits, (digit, i) => {
          const slot = document.createElement('span')
          slot.className = digit === ',' ? 'separator' : i >= digits.length - 3 ? 'digit accent' : 'digit'
          slot.textContent = digit
          return slot
        }))
      } else {
        for (let i = 0; i < digits.length; i++) {
          if (previous[i] === digits[i]) continue
          const slot = number.children[i]
          if (!animate || now - lastPaint > 1.5 * refreshMs) {
            slot.textContent = digits[i]
            continue
          }
          // One strip carries both glyphs at constant opacity, even on a carry.
          const strip = document.createElement('span')
          strip.className = 'reel'
          strip.dataset.from = previous[i]
          strip.textContent = digits[i]
          slot.replaceChildren(strip)
        }
      }
      lastPaint = now
      previous = digits
    }
    function syncCounter() {
      clearInterval(timer)
      if (document.hidden || reduced.matches || !(rate > 0)) return
      paint()
      timer = setInterval(() => paint(true), refreshMs)
    }
    document.addEventListener('visibilitychange', syncCounter)
    reduced.addEventListener('change', syncCounter)
    syncCounter()
  }
  for(const button of $$('[data-sort]')){
    button.onclick=()=>{
      const key=button.dataset.sort, entries=$('#entries'), dir=button.dataset.dir==='asc'?-1:button.dataset.dir==='desc'?1:key==='total'?-1:1
      for(const b of $$('[data-sort]')){delete b.dataset.dir;b.removeAttribute('aria-label')}
      button.dataset.dir=dir>0?'asc':'desc'
      button.setAttribute('aria-label',button.textContent+' sorted '+(dir>0?'ascending':'descending'))
      entries.append(...[...entries.children].sort((a,b)=>dir*(key==='name'?a.dataset.name.localeCompare(b.dataset.name):Number(a.dataset.total)-Number(b.dataset.total))))
    }
  }
})()
