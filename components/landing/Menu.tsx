"use client";

import type {ReactNode} from "react";

export function Menu({children}:{children:ReactNode}) {
  return <details className="mobile-nav"
    onClick={e=>{if(e.target instanceof Element && e.target.closest("a")) e.currentTarget.open=false}}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open=false}}
    onKeyDown={e=>{
      if(e.key==="Escape"){
        e.currentTarget.open=false;
        e.currentTarget.querySelector("summary")?.focus();
      }
    }}>
    <summary aria-label="Navigation"><span/><span/></summary>
    {children}
  </details>;
}
