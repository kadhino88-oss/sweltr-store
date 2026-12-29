/** Stripe Charge.payment_method_details.card.capture_before is Unix seconds. */
export function getCaptureBeforeMs(charge: {
  payment_method_details?: { card?: { capture_before?: number } | null } | null;
} | null): number | null {
  const seconds = charge?.payment_method_details?.card?.capture_before;
  const milliseconds = typeof seconds === "number" ? seconds * 1000 : NaN;
  return Number.isSafeInteger(seconds) && seconds! > 0 && Number.isSafeInteger(milliseconds)
    ? milliseconds : null;
}
