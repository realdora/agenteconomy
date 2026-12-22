// The Google Cart API v2026-04-08 sample stops at cart creation.
// The checkout location and outcome below are controlled examples.
// Amounts in the sample are USD cents, before tax.
export const shirt = { unitCents: 2500, units: 2 };
export const subtotal = shirt.unitCents * shirt.units / 100;

export function cartOutcome(onGoogle: boolean, paid: boolean) {
  return {
    storeOrders: paid ? 1 : 0,
    // A transfer report has no field for the eventual order. Never impute zero.
    googlePurchases: onGoogle ? (paid ? 1 : 0) : null,
  };
}
