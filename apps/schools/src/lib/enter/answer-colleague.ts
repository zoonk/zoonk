import "server-only";
import { sayNotMe, sayYesAsColleague } from "@zoonk/core/schools/alone/colleague";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { keepLanguage } from "./keep-language";

const MAX_LINK = 100;

const answerSchema = z.discriminatedUnion("answer", [
  z.strictObject({ answer: z.literal("no"), link: z.string().max(MAX_LINK) }),
  z.strictObject({
    answer: z.literal("yes"),
    /** What was sent to their address, once it was asked for. */
    code: z
      .string()
      .regex(/^\d{6}$/u)
      .nullable(),
    link: z.string().max(MAX_LINK),
    /** What the page is in. */
    locale: z.enum(SUPPORTED_LOCALES),
  }),
]);
export type SentColleague = z.input<typeof answerSchema>;

/** A yes logs them in, so it isn't a Server Action, whose answer leaving would cut off. */
export async function answerAsColleague(sent: unknown) {
  const parsed = answerSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "notFound" as const };
  }

  const { data } = parsed;

  if (data.answer === "no") {
    return sayNotMe(data.link);
  }

  const said = await sayYesAsColleague({ code: data.code, link: data.link });

  if (said.status === "yes") {
    await keepLanguage(data.locale);
  }

  return said;
}
