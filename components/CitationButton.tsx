"use client";
import { useState } from 'react';
import { trackUsage } from '@/lib/analytics-events';
export function CitationButton({text}:{text:string}){
  const [status,setStatus]=useState('Copy citation');
  return <button type="button" className="copy-citation" data-citation={text} onClick={async()=>{
    try{await navigator.clipboard.writeText(text);setStatus('Citation copied');trackUsage('citation_copy',{destination_type:'clipboard'});}
    catch{setStatus('Copy unavailable — select the citation above');}
  }}><span aria-live="polite">{status}</span></button>;
}
