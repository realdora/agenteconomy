export function analyticsDisabled() {
  try { return localStorage.getItem('ae.analytics.disabled') === '1'; } catch { return false; }
}

type UsageEvent = 'ai_connect'|'open_dashboard'|'data_access_click'|'citation_copy'|'chart_interaction'|'report_share'|'share_landing';

export function trackUsage(name:UsageEvent, parameters:Record<string,string>={}) {
  if(typeof window==='undefined'||analyticsDisabled() || location.hostname !== 'agenteconomy.to')return;
  const w=window as Window & {gtag?:(...args:unknown[])=>void};
  const pageType=location.pathname.startsWith('/stats/')?'stat':location.pathname.startsWith('/reports/')?'report':location.pathname.startsWith('/learn/')?'learn':(location.pathname==='/research'||location.pathname.startsWith('/research/'))?'research':location.pathname==='/'?'home':'protocol_or_info';
  // A blocked tag must never make a successful copy or share look like a failure.
  try { w.gtag?.('event',name,{page_type:pageType,...parameters}); } catch {}
}
