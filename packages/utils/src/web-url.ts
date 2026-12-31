import { z } from "zod";
import { isWebUrl } from "./is-web-url";

/** For every address someone outside Zoonk, or an AI, can set and another person can click. */
export const webUrlSchema = z
  .string()
  .trim()
  .refine((value) => isWebUrl(value), { error: "must be a web address that starts with https://" })
  .meta({ format: "uri" });
