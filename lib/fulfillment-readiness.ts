export function isStoreFulfillmentReady(env: NodeJS.ProcessEnv = process.env) {
  return env.STORE_SALES_ENABLED === "true"
    && isCjApiStoreConfigured(env)
    && isCjWalletPaymentReady(env);
}

export function isCjApiStoreConfigured(env: NodeJS.ProcessEnv = process.env) {
  const name = env.CJ_API_STORE_NAME?.trim();
  return Boolean(name && name.length <= 50 && !/[\r\n\t]/.test(name));
}

export function isCjWalletPaymentReady(env: NodeJS.ProcessEnv = process.env) {
  return env.ORDER_PIPELINE_VALIDATED === "true"
    && env.CJ_API_WALLET_PAYMENT_ENABLED === "true"
    && env.CJ_PAYMENT_FLOW_VALIDATED === "true";
}
