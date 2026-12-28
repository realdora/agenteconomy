;(() => {
  const tabs=[...document.querySelectorAll('.picker [role="tab"]')]
  const mix=document.querySelector('.mix-button')
  const panel=tab=>document.getElementById(tab.getAttribute('aria-controls'))
  mix.onclick=()=>mix.setAttribute('aria-expanded',String(mix.getAttribute('aria-expanded')!=='true'))
  function select(tab){
    if(tab.getAttribute('aria-selected')==='true')return
    for(const button of tabs){
      const on=tab===button
      button.tabIndex=on?0:-1
      button.setAttribute('aria-selected',String(on))
      panel(button).hidden=!on
    }
    panel(tab).querySelector('.chartv')?.dispatchEvent(new Event('ae-chart-show'))
  }
  for(const [index,tab] of tabs.entries()){
    tab.onclick=()=>{
      select(tab)
      const desk=tab.closest('.desk')
      if(mix.offsetWidth && desk.getBoundingClientRect().top>innerHeight*.32)
        desk.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
    }
    tab.onkeydown=e=>{
      const step={ArrowDown:1,ArrowRight:1,ArrowUp:-1,ArrowLeft:-1}[e.key]
      const next=e.key==='Home'?tabs[0]:e.key==='End'?tabs.at(-1):step?tabs[(index+step+tabs.length)%tabs.length]:null
      if(!next)return
      e.preventDefault()
      select(next)
      next.focus()
    }
  }
  function followHash(){
    const target=document.getElementById(location.hash.slice(1))
    const tab=tabs.find(t=>panel(t).contains(target))
    if(tab){select(tab);target.scrollIntoView({block:'start'})}
  }
  addEventListener('hashchange',followHash)
  if(location.hash)followHash()
})()
