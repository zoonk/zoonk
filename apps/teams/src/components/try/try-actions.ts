"use server";

import { type PracticeAnswer } from "@/components/practice/use-practice-action";
import { getCompanyPath } from "@/lib/company-paths";
import { getLanguagePath } from "@/lib/library-paths";
import { getPickedLawPath } from "@/lib/required-paths";
import { getSendPath, getThingPath } from "@/lib/send-paths";
import { NEW_COURSE_PATH } from "@/lib/training-paths";
import { getTryRunPath } from "@/lib/try-paths";
import { findVisit } from "@/lib/visit";
import { type PreviewAnswer } from "@zoonk/core/brands/courses/lesson-preview";
import { showChange } from "@zoonk/core/cache/show-change";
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
import { z } from "zod";

const FAILED = { isFailed: true } as const;

const answerSchema = z.object({
  locale: z.enum(SUPPORTED_LOCALES),
  need: z.string(),
  readyId: z.string(),
});

const lineSchema = z.object({ need: z.string(), position: z.int(), runId: z.string() });

const givingSchema = z.object({
  company: z.string().min(1),
  locale: z.enum(SUPPORTED_LOCALES),
  need: z.string().nullable(),
});

function toRun(
  started: Awaited<ReturnType<typeof startVisitorPractice>>,
  need: string,
): PracticeAnswer {
  return started.status === "started"
    ? { href: getTryRunPath(started.runId, need) }
    : { ...FAILED, ...(started.status === "usedUp" && { reason: "tooMany" }) };
}

export async function answerThemAction(
  sent: Unchecked<z.input<typeof answerSchema>>,
): Promise<PracticeAnswer> {
  const { data } = answerSchema.safeParse(sent);

  if (!data) {
    return FAILED;
  }

  return toRun(await startVisitorPractice(data), data.need);
}

export async function endTryAction(runId: Unchecked<string>) {
  const isEnded = typeof runId === "string" && (await endVisitorPractice(runId));
  showChange();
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

  return toRun(await goBackAsVisitor(data), data.need);
}

export async function checkTriedAnswerAction(input: Unchecked<PreviewAnswer>) {
  return checkTriedAnswer(input);
}

function toPath(brought: Brought, getGivePath: typeof getThingPath): string {
  switch (brought.kind) {
    case "course":
      return getGivePath({ kind: "training", trainingId: brought.trainingId });
    case "law":
      return brought.isReady
        ? getGivePath({ kind: "training", trainingId: brought.trainingId })
        : `/required/${brought.trainingId}`;
    case "language":
      return getLanguagePath(brought.language);
    case "lawPage":
      return getPickedLawPath(brought.cardId);
    case "need":
      return NEW_COURSE_PATH;
    case "practice":
      return getGivePath({ kind: "situation", situationId: brought.situationId });
    default:
      return brought satisfies never;
  }
}

/** Null when they tried nothing. */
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
