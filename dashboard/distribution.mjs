// Serialized with the static dashboard. Keep URLs free of viewer-specific data.
export function chartDistribution(win) {
  const dashboard = 'https://dashboard.agenteconomy.to'
  const embeds = 'https://agenteconomy-embeds.facto-sync-worker.workers.dev'
  const live = win.location.origin === dashboard
  const send = (event, item, action, details = {}) => {
    if (!live || !item) return
    try {
      win.aeTrack?.(event, {page_type:'dashboard', ae_content:item, action, ...details})
    } catch { /* Analytics must not interrupt copying or exporting. */ }
  }
  function link(item, channel) {
    // The Overview's daily activity chart has the same source as the x402 card.
    const path = win.location.pathname.replace(/\.html$/,'')
    const url = new URL(path === '/' ? '/x402' : path, win.location.origin)
    url.hash = item
    if (channel) url.search = new URLSearchParams({
      utm_source:channel,utm_medium:channel.endsWith('_embed')?'referral':'share',
      utm_campaign:'ae_chart',utm_content:item,
    }).toString()
    return url.href
  }
  function arrival() {
    if (!live) return
    const u = new URL(win.location.href), q = u.searchParams
    const keys = ['utm_source','utm_medium','utm_campaign','utm_content']
    if (keys.some(key=>q.getAll(key).length!==1)) return
    const source = q.get('utm_source'), item = q.get('utm_content')
    if (!['live_embed','fixed_embed','snapshot_link','snapshot_native'].includes(source) ||
        q.get('utm_campaign') !== 'ae_chart' ||
        q.get('utm_medium') !== (source.endsWith('_embed')?'referral':'share') ||
        !/^[a-z0-9-]{1,48}$/.test(item) || u.hash !== '#'+item ||
        win.document.getElementById(item)?.querySelector('.chartv')?.dataset.figure !== item) return
    send('share_landing', item, 'chart', {ae_channel:source})
  }
  // Old HTML and the on-site preview always use /assets. The independent
  // image endpoint sees only new embeds copied from the production site.
  const imageURL = file => new URL(live?'/embed/'+file:'/assets/'+file,live?embeds:win.location.origin).href
  return {send,link,arrival,imageURL}
}
