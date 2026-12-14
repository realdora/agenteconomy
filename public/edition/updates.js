// Both public hosts share only a release slug. Previews stay host-local.
;(() => {
  const panel = document.getElementById('whats-new')
  if (!panel) return
  const key = 'ae_updates'
  const version = panel.dataset.version
  const triggers = () => document.querySelectorAll('[data-updates]')
  const close = panel.querySelector('[data-dismiss]')
  let opener, cancelAuto
  function seen() {
    try {
      if (document.cookie.split('; ').includes(key+'='+version)) return true
    } catch {}
    try { return localStorage.getItem(key) === version } catch { return false }
  }
  function remember() {
    const shared = ['agenteconomy.to','dashboard.agenteconomy.to'].includes(location.hostname)
    try {
      document.cookie = key+'='+version+'; Max-Age=31536000; Path=/; SameSite=Lax'+
        (shared ? '; Domain=agenteconomy.to' : '')+(location.protocol==='https:' ? '; Secure' : '')
    } catch {}
    if (!seen()) { try { localStorage.setItem(key,version) } catch {} }
  }
  function toggle(open, by) {
    cancelAuto?.()
    panel.hidden = !open
    triggers().forEach(b=>b.setAttribute('aria-expanded',String(open)))
    if (open) {
      panel.scrollTop = 0
      remember()
      opener = by
      if (by) close.focus({preventScroll:true})
    }
  }
  // A support dialog opened from this panel returns here on close.
  panel.addEventListener("support:return", () => toggle(true,opener))
  panel.addEventListener("support:open", () => toggle(false))
  function dismiss() {
    toggle(false)
    if (opener?.isConnected) opener.focus({preventScroll:true})
  }
  document.addEventListener('click', e => {
    const button = e.target.closest('[data-updates]')
    if (button) {
      const menu = button.closest('details')
      if (menu) menu.open = false
      toggle(panel.hidden,menu?.querySelector('summary') || button)
    } else if (e.target.closest('[data-dismiss]')) dismiss()
    else if (!panel.hidden && (!panel.contains(e.target) || e.target.closest('a'))) toggle(false)
  })
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panel.hidden) dismiss()
  })
  document.addEventListener('focusin', e => {
    if (!panel.hidden && !panel.contains(e.target) && !e.target.closest('[data-updates]')) toggle(false)
  })
  // Count only time in the foreground. An initial scroll event at the top
  // (e.g. when mobile browser chrome settles) isn't a reader scrolling away.
  if (!seen() && location.pathname==='/' && !location.hash) {
    let timer
    const listeners = new AbortController()
    const options = { passive:true, signal:listeners.signal }
    const stop = () => {
      clearTimeout(timer)
      listeners.abort()
      cancelAuto = undefined
    }
    function schedule() {
      clearTimeout(timer)
      if (document.hidden) return
      timer = setTimeout(() => {
        if (document.hidden) return
        stop()
        if (!seen() && window.scrollY <= 0 && location.pathname==='/' && !location.hash &&
            document.activeElement===document.body && !document.querySelector('dialog[open],details[open]')) toggle(true)
      },2200)
    }
    cancelAuto = stop
    for (const event of ['pointerdown','keydown','pagehide'])
      window.addEventListener(event,stop,options)
    window.addEventListener('scroll',() => { if (window.scrollY > 0) stop() },options)
    document.addEventListener('visibilitychange',schedule,options)
    schedule()
  }
})()
