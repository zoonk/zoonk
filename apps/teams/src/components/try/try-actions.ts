"use server";

import { getCompanyPath } from "@/lib/company-paths";
import { getSendPath, getThingPath } from "@/lib/send-paths";
import { NEW_COURSE_PATH } from "@/lib/training-paths";
import { getTogetherPath, getTryRunPath } from "@/lib/try-paths";
import { findVisit } from "@/lib/visit";
import { type PreviewAnswer } from "@zoonk/core/brands/courses/lesson-preview";
import { reviewRun } from "@zoonk/core/practice/review-run";
import { readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { seeChat } from "@zoonk/core/teams/giving/send-to-chat";
import { type Brought, bringVisit } from "@zoonk/core/teams/try/bring-visit";
import {
  endVisitorPractice,
  goBackAsVisitor,
  startVisitorPractice,
} from "@zoonk/core/teams/try/practice-with-visitor";
import { checkTriedAnswer } from "@zoonk/core/teams/try/try-lesson";
import { VISITOR_PLACE } from "@zoonk/core/teams/try/visitor";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { refresh } from "next/cache";
import { z } from "zod";

const FAILED = { isFailed: true } as const;

const answerSchema = z.object({ locale: z.enum(SUPPORTED_LOCALES), readyId: z.string() });
const lineSchema = z.object({ position: z.int(), readyId: z.string(), runId: z.string() });

const givingSchema = z.object({
  company: z.string().min(1),
  locale: z.enum(SUPPORTED_LOCALES),
  need: z.string().nullable(),
});

/** Opens the chat, or the same conversation for two people when no more chats may start. */
export async function answerThemAction(sent: Unchecked<z.input<typeof answerSchema>>) {
  const { data } = answerSchema.safeParse(sent);

  if (!data) {
    return FAILED;
  }

  const started = await startVisitorPractice(data);
  return { href: started ? getTryRunPath(started.runId) : getTogetherPath(data.readyId) };
}

export async function endTryAction(runId: Unchecked<string>) {
  const isEnded = typeof runId === "string" && (await endVisitorPractice(runId));
  refresh();
  return isEnded ? null : FAILED;
}

export async function reviewTryAction(runId: Unchecked<string>) {
  const reviewed =
    typeof runId === "string" ? await reviewRun({ company: VISITOR_PLACE, runId }) : null;

  return reviewed?.status === "ready" ? { review: reviewed.data.review } : FAILED;
}

export async function goBackTryAction(sent: Unchecked<z.input<typeof lineSchema>>) {
  const { data } = lineSchema.safeParse(sent);

  if (!data) {
    return FAILED;
  }

  const { position, readyId, runId } = data;
  const opened = await goBackAsVisitor({ position, runId });
  return { href: opened ? getTryRunPath(opened.runId) : getTogetherPath(readyId) };
}

export async function checkTriedAnswerAction(input: Unchecked<PreviewAnswer>) {
  return checkTriedAnswer(input);
}

/** Where each thing goes next: a message for the group chat while nobody else is there, or the thing's own page. */
function toPath(brought: Brought, getGivePath: typeof getThingPath): string {
  switch (brought.kind) {
    case "course":
      return getGivePath({ kind: "training", trainingId: brought.trainingId });
    case "law":
      return brought.isReady
        ? getGivePath({ kind: "training", trainingId: brought.trainingId })
        : `/required/${brought.trainingId}`;
    case "need":
      return NEW_COURSE_PATH;
    case "practice":
      return getGivePath({ kind: "situation", situationId: brought.situationId });
    default:
      return brought satisfies never;
  }
}

/** Puts what somebody tried in their company, and says where it is now. Null when they tried nothing. */
export async function giveToCompanyAction(sent: Unchecked<z.input<typeof givingSchema>>) {
  const { data } = givingSchema.safeParse(sent);

  if (!data) {
    return null;
  }

  const { company, locale, need } = data;
  const { need: typed, visit } = await findVisit({ locale, need });

  if (typed === "") {
    return null;
  }

  const brought: Brought = visit
    ? await bringVisit({ company, visit })
    : { kind: "need", need: typed };

  const chat = await readTeams(seeChat, { company, input: {} });
  const isForChat = chat.status === "ready" && chat.data.isOpen;

  return {
    href: getCompanyPath(company, toPath(brought, isForChat ? getSendPath : getThingPath)),
    /** For the box it opens on, which never reads somebody's words from an address. */
    need: brought.kind === "need" ? brought.need : null,
  };
}
