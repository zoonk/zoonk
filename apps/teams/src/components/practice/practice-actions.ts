"use server";

import { getCompanyPath } from "@/lib/company-paths";
import { keepLastSaid } from "@zoonk/core/practice/call/hear-call-line";
import { deletePractice } from "@zoonk/core/practice/delete-practice";
import { dropPracticeLine } from "@zoonk/core/practice/drop-line";
import { endPractice } from "@zoonk/core/practice/end-practice";
import { goBackInPractice } from "@zoonk/core/practice/go-back";
import { reviewRun } from "@zoonk/core/practice/review-run";
import { showPractice, takePracticeBack } from "@zoonk/core/practice/show-practice";
import { answerShownPractice } from "@zoonk/core/practice/shown-to-me";
import { startPractice } from "@zoonk/core/practice/start-practice";
import { changeOwn } from "@zoonk/core/teams/access/run-own-capability";
import { changeTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { refresh } from "next/cache";
import { z } from "zod";

const startSchema = z.object({
  company: z.string(),
  isHard: z.boolean(),
  situationId: z.string(),
  workId: z.string().nullable(),
});

const runSchema = z.object({ company: z.string(), runId: z.string() });
const endedCallSchema = runSchema.extend({ lastSaid: z.string() });
const lineSchema = runSchema.extend({ position: z.int() });

const colleagueSchema = startSchema.extend({ side: z.enum(["answer", "play"]) });
const showSchema = runSchema.extend({ toId: z.string() });
const shownSchema = z.object({ company: z.string(), shownId: z.string() });
const answerSchema = shownSchema.extend({ answer: z.string(), line: z.int() });

type Failed = { isFailed: true; reason?: string };
const FAILED: Failed = { isFailed: true };

/** With the reason core gave, for the button that has words for it. */
function toFailed(answer: TeamsAnswer<unknown>): Failed {
  return { isFailed: true, reason: answer.status === "refused" ? answer.reason : undefined };
}

/** Where the browser goes next. An action can't read the page's language, so it never redirects itself. */
function goTo({ company, path }: { company: string; path: string }) {
  return { href: getCompanyPath(company, path) };
}

function openRun({ company, runId }: z.infer<typeof runSchema>) {
  return goTo({ company, path: `/practice/run/${runId}` });
}

async function start(
  channel: "chat" | "phone",
  sent: Unchecked<z.infer<typeof startSchema>>,
): Promise<Failed | { href: string }> {
  const parsed = startSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, isHard, situationId, workId } = parsed.data;

  const started = await changeOwn(startPractice, {
    company,
    input: { channel, isHard, situationId, workId },
  });

  return started.status === "ready"
    ? openRun({ company, runId: started.data.runId })
    : toFailed(started);
}

export async function startChatAction(sent: Unchecked<z.infer<typeof startSchema>>) {
  return start("chat", sent);
}

/** The practice itself, whose page then connects the call with the microphone the press opened. */
export async function startCallAction(sent: Unchecked<z.infer<typeof startSchema>>) {
  return start("phone", sent);
}

export async function goBackAction(sent: Unchecked<z.infer<typeof lineSchema>>) {
  const parsed = lineSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, position, runId } = parsed.data;
  const opened = await changeOwn(goBackInPractice, { company, input: { position, runId } });

  return opened.status === "ready"
    ? openRun({ company, runId: opened.data.runId })
    : toFailed(opened);
}

/** Ends a chat, or shows the end of one they left. The moment it turned comes after, from `reviewAction`. */
export async function endAction(sent: Unchecked<z.infer<typeof runSchema>>) {
  const parsed = runSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, runId } = parsed.data;
  const ended = await changeOwn(endPractice, { company, input: { runId } });
  refresh();
  return ended.status === "ready" ? null : FAILED;
}

/** Ends a call, whoever hung up, and keeps what the other person said last. */
export async function endCallAction(sent: Unchecked<z.infer<typeof endedCallSchema>>) {
  const parsed = endedCallSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, lastSaid, runId } = parsed.data;
  await keepLastSaid({ answered: lastSaid, company, runId });
  const ended = await changeOwn(endPractice, { company, input: { runId } });
  refresh();
  return ended.status === "ready" ? null : FAILED;
}

export async function reviewAction(sent: Unchecked<z.infer<typeof runSchema>>) {
  const parsed = runSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, runId } = parsed.data;
  const reviewed = await reviewRun({ company, runId });
  return reviewed.status === "ready" ? { review: reviewed.data.review } : FAILED;
}

export async function dropLineAction(sent: Unchecked<z.infer<typeof lineSchema>>) {
  const parsed = lineSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, position, runId } = parsed.data;
  const dropped = await changeOwn(dropPracticeLine, { company, input: { position, runId } });
  refresh();
  return dropped.status === "ready" ? null : FAILED;
}

export async function startColleagueAction(sent: Unchecked<z.infer<typeof colleagueSchema>>) {
  const parsed = colleagueSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, isHard, side, situationId, workId } = parsed.data;

  const started = await changeOwn(startPractice, {
    company,
    input: { channel: "colleague", isHard, side, situationId, workId },
  });

  return started.status === "ready"
    ? goTo({ company, path: `/practice/run/${started.data.runId}` })
    : FAILED;
}

export async function endColleagueAction(sent: Unchecked<z.infer<typeof runSchema>>) {
  const parsed = runSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, runId } = parsed.data;
  const ended = await changeOwn(endPractice, { company, input: { runId } });
  return ended.status === "ready" ? goTo({ company, path: "/practice" }) : FAILED;
}

export async function showAction(sent: Unchecked<z.infer<typeof showSchema>>) {
  const parsed = showSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, runId, toId } = parsed.data;
  const shown = await changeOwn(showPractice, { company, input: { runId, toId } });

  return shown.status === "ready"
    ? goTo({ company, path: `/practice/shown/${shown.data.shownId}` })
    : FAILED;
}

export async function takeBackAction(sent: Unchecked<z.infer<typeof shownSchema>>) {
  const parsed = shownSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, shownId } = parsed.data;
  const taken = await changeOwn(takePracticeBack, { company, input: { shownId } });
  return taken.status === "ready" ? goTo({ company, path: "/practice" }) : FAILED;
}

export async function answerShownAction(sent: Unchecked<z.infer<typeof answerSchema>>) {
  const parsed = answerSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { answer, company, line, shownId } = parsed.data;

  const answered = await changeTeams(answerShownPractice, {
    company,
    input: { answer, line, shownId },
  });

  refresh();
  return answered.status === "ready" ? null : FAILED;
}

export async function deleteAction(sent: Unchecked<z.infer<typeof runSchema>>) {
  const parsed = runSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, runId } = parsed.data;
  const deleted = await changeOwn(deletePractice, { company, input: { runId } });
  return deleted.status === "ready" ? goTo({ company, path: "/practice" }) : FAILED;
}
