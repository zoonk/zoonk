import { betterAuth } from "better-auth/minimal";
import { bearer } from "better-auth/plugins";
import { guestPlugin } from "../plugins/guest";
import { baseAuthConfig, baseAuthPlugins, signInDatabaseHooks } from "../server";

/** What another workspace's `vi.mock("@zoonk/auth")` factory builds its test server from. */
export const authHarness = {
  baseAuthConfig,
  baseAuthPlugins,
  bearer,
  betterAuth,
  guestPlugin,
  signInDatabaseHooks,
};
