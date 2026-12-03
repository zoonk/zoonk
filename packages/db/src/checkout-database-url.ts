import { requireCheckoutDatabase } from "./checkout-database";
import { getDatabaseUrl } from "./local-database";

export function databaseUrl(): string {
  return requireCheckoutDatabase(getDatabaseUrl());
}
