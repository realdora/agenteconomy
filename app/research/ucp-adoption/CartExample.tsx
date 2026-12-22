"use client";

import { useState } from "react";
import { cartOutcome, shirt, subtotal } from "@/lib/ucp-cart";
import "./cart.css";

function Shirts() {
  const shape = "M-9-24l-11 4-11 14 11 8 5-6v27h30V-4l5 6 11-8-11-14-11-4Q0-12-9-24Z";
  return <svg viewBox="0 0 96 76" aria-hidden="true">
    <g transform="translate(36 35) rotate(-17)">
      <path d={shape} fill="#b2382d" />
    </g>
    <g transform="translate(58 41) rotate(13)">
      <path d={shape} fill="#e35741" stroke="#fffaf1" strokeWidth="2" strokeLinejoin="round" />
      <path d="M-11-23Q0-7 11-23M-14 18H14M-28-9l10 7m46-7-10 7" fill="none" stroke="#a12f22" strokeWidth="1.25" />
    </g>
  </svg>;
}

export default function CartExample() {
  const [onGoogle, setOnGoogle] = useState(false);
  const [paid, setPaid] = useState(true);
  const { storeOrders, googlePurchases } = cartOutcome(onGoogle, paid);
  return <figure className="cart-demo">
    <figcaption>Where the shopper pays <span>Illustration</span></figcaption>
    <div className="cart-item">
      <Shirts />
      <div><strong>Red T-shirts</strong><span>{shirt.units} × ${shirt.unitCents / 100}</span></div>
      <div><strong>${subtotal}</strong><span>Before tax</span></div>
    </div>
    <div className="cart-choice">
      <span>Checkout</span>
      <div role="group" aria-label="Checkout location">
        <button type="button" aria-pressed={!onGoogle} onClick={() => setOnGoogle(false)}>Store website</button>
        <button type="button" aria-pressed={onGoogle} onClick={() => setOnGoogle(true)}>Google</button>
      </div>
    </div>
    <div className="cart-choice">
      <span>Shopper</span>
      <div role="group" aria-label="Shopper outcome">
        <button type="button" aria-pressed={paid} onClick={() => setPaid(true)}>Pays</button>
        <button type="button" aria-pressed={!paid} onClick={() => setPaid(false)}>Abandons cart</button>
      </div>
    </div>
    <div className="cart-reports" aria-live="polite" aria-atomic="true">
      <dl>
        <div><dt>Store records</dt><dd>{storeOrders} paid {storeOrders ? "order" : "orders"}</dd></div>
        <div><dt>Google UCP report</dt><dd>{googlePurchases === null ? "1 click" : googlePurchases + (paid ? " purchase" : " purchases")}</dd></div>
      </dl>
      <div className="cart-note">{googlePurchases === null
        ? paid
          ? `The shopper paid $${subtotal} on the store’s website. Google recorded the click that opened it.`
          : "The shopper left without paying. Google still counts the click that opened the store’s website."
        : googlePurchases
          ? "The shopper paid on Google, so both the store and Google record the sale."
          : "The shopper started checkout on Google but left before paying."}</div>
    </div>
  </figure>;
}
