// File exports and review deployments are interactive but never send a draft.
;(() => {
  const panel=document.querySelector('#suggest'),form=panel.querySelector('form')
  const heading=panel.querySelector('h2'),copy=panel.querySelector('#suggest-copy')
  const button=form.querySelector('button[type=submit]'),result=panel.querySelector('.source-result')
  const error=form.querySelector('[role=alert]'),fields=form.elements
  const live=location.origin==='https://dashboard.agenteconomy.to'
  if(!live)form.querySelector('small span').textContent='Preview only. Nothing will be sent.'

  function openFromLink(){
    if(location.hash!=='#submit-source')return
    try{history.replaceState(history.state,'',location.href.split('#')[0])}catch{}
    if(!panel.open)panel.showModal()
  }
  window.addEventListener('hashchange',openFromLink)
  openFromLink()

  function invalid(key,message){
    const field=fields.namedItem(key)
    field.setAttribute('aria-invalid','true')
    field.setAttribute('aria-describedby',error.id)
    error.textContent=message
    field.focus()
  }
  form.oninput=()=>{
    error.textContent=''
    for(const field of form.querySelectorAll('[aria-invalid]')){
      field.removeAttribute('aria-invalid')
      field.removeAttribute('aria-describedby')
    }
  }
  function complete(){
    form.reset()
    form.hidden=copy.hidden=true
    heading.textContent=live?'Thanks for the suggestion':'Preview complete'
    result.hidden=false
    result.querySelector('p').textContent=live?'We received your source and will review it.':'The form is ready. This preview didn’t send your suggestion.'
    if(panel.open)result.querySelector('button').focus()
  }
  panel.addEventListener('close',()=>{
    if(result.hidden)return
    result.hidden=true
    form.hidden=copy.hidden=false
    heading.textContent='Submit a source'
  })
  form.onsubmit=async event=>{
    event.preventDefault()
    if(button.disabled)return
    const data=Object.fromEntries(new FormData(form))
    for(const key in data)data[key]=data[key].trim()
    if(!data.source)return invalid('source','Enter the name of the source.')
    if(!data.url)return invalid('url','Add a link to the public source.')
    try{
      const link=new URL(/^[a-z][\w+.-]*:/i.test(data.url)?data.url:'https://'+data.url)
      if(!['http:','https:'].includes(link.protocol)||link.username||link.password||!link.hostname.includes('.')||
        /\s/.test(data.url)||link.href.length>2048)throw Error()
      data.url=link.href
    }catch{return invalid('url','Enter a public web address, such as example.org/report.')}
    if(data.email&&(!fields.email.validity.valid||!data.email.split('@')[1]?.includes('.')))
      return invalid('email','Enter a valid email address or leave it blank.')
    if(!live)return complete()
    error.textContent=''
    button.disabled=true
    button.querySelector('span').textContent='Sending…'
    for(const field of form.querySelectorAll('input,textarea'))field.readOnly=true
    try{
      const response=await fetch('https://agenteconomy.to/api/sources',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),
        credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)
      })
      if(response.status===429)error.textContent='Too many suggestions. Wait a few minutes and try again.'
      else if(response.status===400)error.textContent='Check your source name, public link and email, then try again.'
      else if(response.ok&&(await response.json()).received===true)complete()
      else throw Error()
    }catch{
      error.textContent='We couldn’t confirm delivery. Your draft is still here. Please try again.'
    }finally{
      for(const field of form.querySelectorAll('input,textarea'))field.readOnly=false
      button.disabled=false
      button.querySelector('span').textContent='Send suggestion'
    }
  }
})()
