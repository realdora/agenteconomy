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
    const desktop = window.matchMedia("(min-width: 901px)");
    const resetMenu = () => {
      if (desktop.matches && menu.current) menu.current.open = false;
    };
    desktop.addEventListener("change", resetMenu);
    document.addEventListener("pointerdown", closeOutside, true);
    document.addEventListener("focusin", closeOutside);
    return () => {
      desktop.removeEventListener("change", resetMenu);
      document.removeEventListener("pointerdown", closeOutside, true);
      document.removeEventListener("focusin", closeOutside);
    };
  }, []);

  function dismiss() {
    if (!menu.current) return;
    menu.current.open = false;
    menu.current.querySelector("summary")?.focus({ preventScroll: true });
  }

  return <details ref={menu} className="mobile-nav"
    onClick={event => {
      if (!(event.target instanceof Element)) return;
      if (event.target.matches(".menu-shade")) dismiss();
      if (event.target.closest("a")) event.currentTarget.open = false;
    }}
    onKeyDown={event => { if (event.key === "Escape") dismiss(); }}>
    <summary aria-label="Navigation"><span/><span/></summary>
    <div className="menu-shade" aria-hidden="true" />
    {children}
  </details>;
}
