import "server-only";
import { type Filter } from "@zoonk/db";

export const NOT_BANNED = [
  { banned: { isNull: true } },
  { banned: false },
] satisfies Filter<"users">[];

/** Whose account can own a company: banned until a day comes back then, and banned for good never does. */
export const COMES_BACK = {
  OR: [...NOT_BANNED, { banExpires: { isNotNull: true } }],
} satisfies Filter<"users">;
