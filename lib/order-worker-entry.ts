import { getOrderStore } from "@/lib/postgres-runtime";
import { getStripeClient } from "@/lib/stripe";
import { makeOrderWorkerProviders } from "@/lib/order-worker-runtime";
import { runOneOrderJob } from "@/lib/order-worker";

export async function runOrderWorkerTick(): Promise<{ processed: boolean; actions: string[] }> {
  if (process.env.ORDER_WORKER_ENABLED !== "true" || process.env.ORDER_PIPELINE_VALIDATED !== "true") {
    return { processed: false, actions: [] };
  }
  const store = getOrderStore();
  const stripe = getStripeClient();
  if (!store || !stripe) throw new Error("Order worker dependencies unavailable");
  const providers = makeOrderWorkerProviders(store, stripe);
  const actions: string[] = [];
  // Drain a small bounded batch so a fresh order can advance through the
  // durable states in one scheduled invocation without monopolizing a function.
  for (let count = 0; count < 5; count += 1) {
    const action = await runOneOrderJob(store, providers);
    if (!action) break;
    actions.push(action);
  }
  return { processed: actions.length > 0, actions };
}
