import { type CliLoginAccess } from "@zoonk/core/staff/decide-cli-login";

/** What someone runs to start the login this page approves. */
export const LOGIN_COMMANDS: Record<CliLoginAccess, string> = {
  companies: "npx zoonk login",
  staff: "pnpm zoonk login",
};
