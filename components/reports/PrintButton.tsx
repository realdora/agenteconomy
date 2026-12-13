"use client";

export function PrintButton(){
  return (
    <button className="print-button" title="Print or save PDF" aria-label="Print or save PDF" type="button" onClick={()=>window.print()}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM16 11.5h2"/>
      </svg>
      Print / PDF
    </button>
  );
}
