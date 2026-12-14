"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function Menu({children}:{children:ReactNode}) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    // Safari blurs the summary before a tap on a button, with no relatedTarget.
    // Closing on blur removes the button before its click can reach the page.
    const closeOutside = (event: Event) => {
      const current = menu.current;
      if (current?.open && event.target instanceof Node && !current.contains(event.target)) {
        current.open = false;
      }
    };
    document.addEventListener("pointerdown", closeOutside, true);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside, true);
      document.removeEventListener("focusin", closeOutside);
    };
  }, []);

  return <details ref={menu} className="mobile-nav"
    onClick={e=>{if(e.target instanceof Element && e.target.closest("a")) e.currentTarget.open=false}}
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
