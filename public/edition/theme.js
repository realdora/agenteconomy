// Inline before paint on both sites. Keep in sync with public/edition/theme.js.
;(() => {
  const root = document.documentElement
  const system = matchMedia('(prefers-color-scheme: dark)')
  const shared = ['agenteconomy.to', 'dashboard.agenteconomy.to'].includes(location.hostname)
  const key = 'ae.theme'
  const valid = value => value === 'dark' || value === 'light' ? value : null
  let choice = null
  function cached() {
    try { return valid(localStorage.getItem(key)) } catch { return null }
  }
  function preference() {
    try { return valid(document.cookie.match(/(?:^|;\s*)ae_theme=(light|dark)(?:;|$)/)?.[1]) }
    catch { return null }
  }
  function store(value) {
    try {
      const flags = '; Path=/; Max-Age=31536000; SameSite=Lax' +
        (location.protocol === 'https:' ? '; Secure' : '') +
        (shared ? '; Domain=agenteconomy.to' : '')
      document.cookie = 'ae_theme=' + value + flags
    } catch {}
    try { localStorage.setItem(key, value) } catch {}
  }
  function apply(value) {
    choice = value
    const theme = value || (system.matches ? 'dark' : 'light')
    if (root.dataset.theme === theme) return
    root.dataset.theme = theme
    const bar = document.querySelector('meta[name="theme-color"]')
    if (bar) bar.content = theme === 'dark' ? '#101815' : '#faf8f4'
    document.dispatchEvent(new Event('ae-theme-change'))
  }
  function sync() {
    const saved = preference()
    if (saved && saved !== cached()) {
      try { localStorage.setItem(key, saved) } catch {}
    }
    apply(saved || cached() || choice)
  }

  // Preserve a setting from the Dashboard's former local-only switch.
  const legacy = cached()
  if (legacy && !preference()) store(legacy)
  sync()
  document.addEventListener('click', event => {
    if (!event.target.closest?.('[data-theme-toggle]')) return
    const value = root.dataset.theme === 'dark' ? 'light' : 'dark'
    store(value)
    apply(value)
  })
  system.addEventListener('change', sync)
  window.addEventListener('pageshow', sync)
  window.addEventListener('focus', sync)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync() })
  window.addEventListener('storage', event => { if (event.key === key) sync() })
  window.cookieStore?.addEventListener('change', event => {
    if (event.changed.some(cookie => cookie.name === 'ae_theme')) sync()
  })
})()
