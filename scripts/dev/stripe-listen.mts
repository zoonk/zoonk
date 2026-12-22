import { AUTH_BASE_PATH } from "../../apps/api/src/lib/auth-base-path.ts";
import { getPortlessEnvironment, getServiceUrl } from "./config.mts";
import { applyCommandExit, runForegroundCommand } from "./process.mts";
import { startProxy } from "./proxy.mts";

const currentDirectory = process.cwd();

function getApiUrl(): string {
  if (process.env.PORTLESS === "0") {
    return "http://localhost:4000";
  }

  const environment = { ...process.env, ...getPortlessEnvironment() };

  startProxy({ currentDirectory, environment });

  return getServiceUrl({ currentDirectory, environment, serviceName: "api" });
}

const webhook = new URL(`${AUTH_BASE_PATH}/stripe/webhook`, getApiUrl());

const result = await runForegroundCommand({
  args: [
    "listen",
    "--events",
    "checkout.session.completed,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,invoice.created,invoice.finalized,invoice.paid,invoice.payment_failed",
    "--forward-to",
    webhook.href,
  ],
  command: "stripe",
  currentDirectory,
  environment: process.env,
});

applyCommandExit(result);
