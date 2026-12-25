import { type CliLoginAccess } from "@zoonk/core/staff/decide-cli-login";

export const LOGIN_COMMANDS: Record<CliLoginAccess, string> = {
  companies: "npx zoonk login",
  staff: "pnpm zoonk login",
};
