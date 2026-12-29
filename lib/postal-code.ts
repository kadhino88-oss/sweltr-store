/** Canonicalize the destination before requesting CJ freight and Stripe Checkout. */
export function normalizePostalCode(country: string, input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input.trim().toUpperCase().replace(/\s+/g, " ");
  if (country === "CH") return /^\d{4}$/.test(code) ? code : null;
  if (country === "FR") return /^\d{5}$/.test(code) ? code : null;
  if (country === "US") return /^\d{5}(?:-\d{4})?$/.test(code) ? code : null;
  if (country === "CA") {
    const compact = code.replace(/ /g, "");
    return /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z]\d[ABCEGHJ-NPRSTV-Z]\d$/.test(compact)
      ? `${compact.slice(0, 3)} ${compact.slice(3)}` : null;
  }
  return /^[A-Z0-9][A-Z0-9 -]{0,10}[A-Z0-9]$/.test(code) ? code : null;
}
