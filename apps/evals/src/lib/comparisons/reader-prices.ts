import { GATEWAY_PRICES } from "@zoonk/ai/pricing/call-cost";
import { type GatewayPrices, fetchGatewayPrices } from "@zoonk/ai/pricing/gateway-prices";

let refreshed: Promise<GatewayPrices> | undefined;

export function pricesFor(modelIds: string[]) {
  if (modelIds.every((model) => GATEWAY_PRICES.models[model])) {
    return Promise.resolve(GATEWAY_PRICES);
  }

  refreshed ??= fetchGatewayPrices();
  return refreshed;
}
