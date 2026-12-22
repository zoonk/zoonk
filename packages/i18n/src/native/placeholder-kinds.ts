import { z } from "zod";
import { type Kinds } from "../translations/messages.ts";

const PrintfArguments = z
  .object({ byName: z.record(z.string(), z.object({ suffix: z.string() })) })
  .optional();

/** The Apple and Android codecs keep each argument's printf conversion on the decoded English; `%@` is Apple's `%s`. */
export function placeholderKinds(printf: unknown): Kinds {
  return Object.fromEntries(
    Object.entries(PrintfArguments.parse(printf)?.byName ?? {}).map(([name, { suffix }]) => [
      name,
      suffix.endsWith("@") ? "s" : suffix.at(-1),
    ]),
  );
}
