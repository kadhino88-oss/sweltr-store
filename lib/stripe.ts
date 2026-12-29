import Stripe from "stripe";

let stripeClient: Stripe | undefined;

export function getStripeClient(env: NodeJS.ProcessEnv = process.env): Stripe | null {
  // Isolated QA credentials are preview-only. They cannot shadow the live key
  // in Production, even if Vercel variables are copied between environments.
  const secretKey = env.VERCEL_ENV === "preview" && env.ORDER_WORKER_QA_STRIPE_KEY
    ? env.ORDER_WORKER_QA_STRIPE_KEY
    : env.STRIPE_SECRET_KEY;
  if (env.VERCEL_ENV === "preview" && env.ORDER_WORKER_QA_STRIPE_KEY && !secretKey?.startsWith("sk_test_")) {
    return null;
  }
  if (!secretKey) return null;

  stripeClient ??= new Stripe(secretKey, { apiVersion: "2026-11-18.endive" });
  return stripeClient;
}

export function getStripeErrorDetails(error: unknown) {
  if (!(error instanceof Error)) {
    return { message: String(error) };
  }

  const stripeError = error as Error & {
    type?: unknown;
    code?: unknown;
    statusCode?: unknown;
    requestId?: unknown;
  };

  return {
    name: stripeError.name,
    message: stripeError.message,
    type: stripeError.type,
    code: stripeError.code,
    statusCode: stripeError.statusCode,
    requestId: stripeError.requestId,
  };
}
