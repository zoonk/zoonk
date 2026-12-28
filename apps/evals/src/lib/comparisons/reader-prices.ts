import { type GatewayPrices, fetchGatewayPrices } from "@zoonk/ai/pricing/gateway-prices";
import { PRICES } from "../prices";

let refreshed: Promise<GatewayPrices> | undefined;

export function pricesFor(modelIds: string[]) {
  if (modelIds.every((model) => PRICES.models[model])) {
    return Promise.resolve(PRICES);
  }

  refreshed ??= fetchGatewayPrices();
  return refreshed;
}
