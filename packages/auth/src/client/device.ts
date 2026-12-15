import { createAuthClient } from "better-auth/client";
import { deviceAuthorizationClient } from "better-auth/client/plugins";
import { BETTER_AUTH_BASE_PATH } from "../config";

export const authClient = createAuthClient({
  basePath: BETTER_AUTH_BASE_PATH,
  plugins: [deviceAuthorizationClient()],
});
