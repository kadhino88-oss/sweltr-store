import { createHash } from "node:crypto";

export function getCjReference(sessionId: string): string {
  const match = /^cs_(test|live)_[A-Za-z0-9_]+$/.exec(sessionId);
  if (!match) throw new Error("Invalid Stripe session identity");
  return `SWELTR-${match[1] === "test" ? "T" : "L"}-${createHash("sha256").update(sessionId).digest("hex").slice(0, 40)}`;
}
export function isSweltrReference(reference: string): boolean {
  return /^SWELTR-[TL]-[0-9a-f]{40}$/.test(reference)
    || /^SWELTR-cs_(test|live)_[A-Za-z0-9_]+$/.test(reference);
}
