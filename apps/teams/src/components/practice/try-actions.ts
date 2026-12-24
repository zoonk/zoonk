"use server";

import { getCompanyPath } from "@/lib/company-paths";
import { readHint } from "@zoonk/core/practice/practice-hint";
import { startTry, tryInput } from "@zoonk/core/practice/try-situation";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const FAILED = { isFailed: true } as const;
const trySchema = tryInput.extend({ company: z.string() });
const hintSchema = z.object({ company: z.string(), runId: z.string() });

/** Talks to the person on a page before anybody gets it. Says why when it can't start. */
export async function trySituationAction(
  sent: Unchecked<z.infer<typeof trySchema>>,
): Promise<TeamsAnswer<{ href: string }>> {
  const parsed = trySchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "notFound" };
  }

  const { company } = parsed.data;
  const started = await startTry(parsed.data);

  return started.status === "ready"
    ? {
        data: { href: getCompanyPath(company, `/practice/run/${started.data.runId}`) },
        status: "ready",
      }
    : started;
}

/** One hint, for somebody in a company or a visitor. */
export async function hintAction(sent: Unchecked<z.infer<typeof hintSchema>>) {
  const parsed = hintSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const hint = await readHint(parsed.data);
  return hint.status === "ready" ? { goal: hint.data.goal } : FAILED;
}
