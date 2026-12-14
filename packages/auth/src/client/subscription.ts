import { stripeClient } from "@better-auth/stripe/client";
import { createAuthClient } from "better-auth/client";
import { BETTER_AUTH_BASE_PATH } from "../config";

export const authClient = createAuthClient({
  basePath: BETTER_AUTH_BASE_PATH,
  plugins: [stripeClient({ subscription: true })],
});
