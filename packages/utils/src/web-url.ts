import { z } from "zod";

/** A URL parser drops these before it reads the scheme, so "java\tscript:" runs as "javascript:". */
const HIDDEN_CHARACTERS = /[\s\p{Cc}\p{Cf}]/u;

/**
 * An address safe to put behind a link: http or https with a host, and no user name to pass one
 * site off as another. Anything else a person might click could run code in their page.
 */
export function isWebUrl(value: string): boolean {
  if (HIDDEN_CHARACTERS.test(value) || !URL.canParse(value)) {
    return false;
  }

  const { hostname, password, protocol, username } = new URL(value);
  return ["http:", "https:"].includes(protocol) && hostname !== "" && !username && !password;
}

/** For every address someone outside Zoonk, or an AI, can set and another person can click. */
export const webUrlSchema = z
  .string()
  .trim()
  .refine((value) => isWebUrl(value), { error: "must be a web address that starts with https://" })
  .meta({ format: "uri" });
