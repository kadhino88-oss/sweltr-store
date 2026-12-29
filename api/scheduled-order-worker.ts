import { handleSchedule } from "@vercel/schedules";
import { runOrderWorkerTick } from "../lib/order-worker-entry";

export default handleSchedule(async () => {
  // The platform invokes this private function. The durable outbox remains the
  // source of truth, so duplicate schedule deliveries are safe.
  await runOrderWorkerTick();
});
