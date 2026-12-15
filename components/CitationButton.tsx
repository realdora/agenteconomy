"use client";
import { useState } from 'react';
import { citationId } from '@/lib/distribution.mjs';
import { trackUsage } from '@/lib/analytics-events';
export function CitationButton({text}:{text:string}){
  const [status,setStatus]=useState('Copy citation');
  return <button type="button" className="copy-citation" data-citation={text} onClick={async()=>{
    try{await navigator.clipboard.writeText(text);setStatus('Citation copied');trackUsage('citation_copy',{destination_type:'clipboard',action:'copy_citation',ae_content:citationId(location.pathname)});}
    catch{setStatus('Copy unavailable — select the citation above');}
  }}><span aria-live="polite">{status}</span></button>;
}
