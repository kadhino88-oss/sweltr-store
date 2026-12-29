import { getOrderStore } from "@/lib/postgres-runtime";
import { getStripeClient } from "@/lib/stripe";
import { makeOrderWorkerProviders } from "@/lib/order-worker-runtime";
import { runOneOrderJob } from "@/lib/order-worker";

export async function runOrderWorkerTick(): Promise<{ processed: boolean; action: string | null }> {
  if (process.env.ORDER_WORKER_ENABLED !== "true" || process.env.ORDER_PIPELINE_VALIDATED !== "true") {
    return { processed: false, action: null };
  }
  const store = getOrderStore();
  const stripe = getStripeClient();
  if (!store || !stripe) throw new Error("Order worker dependencies unavailable");
  const providers = makeOrderWorkerProviders(store, stripe);
  const action = await runOneOrderJob(store, providers);
  return { processed: action !== null, action };
}
