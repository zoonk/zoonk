import { type BetterAuthOptions } from "better-auth/types";

export const plainPasswords = {
  enabled: true,
  password: {
    hash: async (password) => password,
    verify: async ({ hash, password }) => hash === password,
  },
} satisfies BetterAuthOptions["emailAndPassword"];
