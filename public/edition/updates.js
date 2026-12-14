// Both public hosts share only a release slug. Previews stay host-local.
;(() => {
  const panel = document.getElementById('whats-new')
  if (!panel) return
  const key = 'ae_updates'
  const version = panel.dataset.version
  const visit = 'visit.' + version
  const untilUpdate = panel.querySelector('[data-until-update]')
  const list = panel.querySelector('.news-entries')
  const triggers = () => document.querySelectorAll('[data-updates]')
  const close = panel.querySelector('[data-dismiss]')
  let opener, cancelAuto
  // Keep the existing release marker for readers who have already seen it.
  // An unchecked box replaces it with a session cookie on the same hosts.
  function cookie() {
    try {
      return document.cookie.split(/;\s*/).find(s=>s.startsWith(key+'='))?.slice(key.length+1)
    } catch {}
  }
  function preference() {
    const saved = cookie()
    if (saved) return saved
    try { if (localStorage.getItem(key) === version) return version } catch {}
    try { if (sessionStorage.getItem(key) === visit) return visit } catch {}
  }
  function seen(saved = preference()) {
    return saved === version || saved === visit
  }
  function remember() {
    const shared = ['agenteconomy.to','dashboard.agenteconomy.to'].includes(location.hostname)
    const value = untilUpdate.checked ? version : visit
    try {
      document.cookie = key+'='+value+'; Path=/; SameSite=Lax'+
        (untilUpdate.checked ? '; Max-Age=31536000' : '')+
        (shared ? '; Domain=agenteconomy.to' : '')+(location.protocol==='https:' ? '; Secure' : '')
    } catch {}
    const stored = cookie() === value
    try {
      if (!stored && untilUpdate.checked) localStorage.setItem(key,version)
      else localStorage.removeItem(key)
    } catch {}
    try {
      if (!stored && !untilUpdate.checked) sessionStorage.setItem(key,visit)
      else sessionStorage.removeItem(key)
    } catch {}
  }
  untilUpdate.addEventListener('change',remember)
  function toggle(open, by) {
    cancelAuto?.()
    panel.hidden = !open
    triggers().forEach(b=>b.setAttribute('aria-expanded',String(open)))
    if (open) {
      list.scrollTop = 0
      const saved = preference()
      untilUpdate.checked = saved !== visit
      if (!seen(saved)) remember()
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
