import "server-only";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getPracticeHelp } from "../../practice/danger/get-practice-help";
import { endPractice } from "../../practice/end-practice";
import { goBackInPractice } from "../../practice/go-back";
import { countTimes } from "../../practice/next-scene";
import { READY_SITUATIONS, getReadyPage } from "../../practice/ready/ready-situations";
import { pickScene } from "../../practice/scene";
import { type SeenPractice, seePractice } from "../../practice/see-practice";
import { openRun } from "../../practice/start-practice";
import { defineOwnChange } from "../access/define-teams-capability";
import { type TeamsAnswer, notThere } from "../access/teams-answer";
import { runVisitorCapability } from "./run-visitor";
import { startVisitor } from "./visitor";

const startReadyPractice = defineOwnChange({
  input: z.strictObject({ locale: z.string(), readyId: z.string() }),
  name: "startReadyPractice",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ actor, db, now, tx }, { locale, readyId }) => {
    const ready = READY_SITUATIONS.find(({ id }) => id === readyId);

    if (!ready) {
      return notThere();
    }

    const { language, page } = getReadyPage(ready, locale);

    // Another secret each time, and always the person the page they came from named.
    return openRun({
      actor,
      data: { channel: "chat", situationId: null, workId: null },
      db,
      now,
      toPage: async () => ({
        isHard: false,
        language,
        scene: pickScene({ page, timesBefore: await countTimes({ db, tx }) }),
      }),
      tx,
    });
  },
});

type StartedVisit = { runId: string; status: "started" } | { status: "failed" | "usedUp" };

function toStarted(opened: TeamsAnswer<{ runId: string }>): StartedVisit {
  if (opened.status === "ready") {
    return { runId: opened.data.runId, status: "started" };
  }

  return { status: opened.status === "refused" ? "usedUp" : "failed" };
}

/**
 * `usedUp`: nothing more with AI starts today, for anybody or for this visitor. The same conversation with
 * somebody beside them still does, since it costs nothing.
 */
export async function startVisitorPractice({
  locale,
  readyId,
}: {
  locale: SupportedLocale;
  readyId: string;
}): Promise<StartedVisit> {
  const { data: opened, error } = await safeAsync(async () => {
    const visitor = await startVisitor();

    return (
      visitor &&
      runVisitorCapability({ capability: startReadyPractice, sent: { locale, readyId }, visitor })
    );
  });

  // A minute with more visitors than our database opens at once is no reason to show anybody an error page.
  if (error) {
    reportFailure("A visitor's practice couldn't start", { error: withoutPayload(error) });
  }

  return opened ? toStarted(opened) : { status: "failed" };
}

export async function seeVisitorPractice({
  country,
  runId,
}: {
  country: string | null;
  runId: string;
}): Promise<SeenPractice | null> {
  const seen = await runVisitorCapability({ capability: seePractice, sent: { runId } });

  if (seen.status !== "ready") {
    return null;
  }

  const danger = seen.data.end?.danger ?? null;
  return { ...seen.data, help: danger && getPracticeHelp({ country, danger }) };
}

export async function endVisitorPractice(runId: string): Promise<boolean> {
  const ended = await runVisitorCapability({ capability: endPractice, sent: { runId } });
  return ended.status === "ready";
}

export async function goBackAsVisitor(sent: {
  position: number;
  runId: string;
}): Promise<StartedVisit> {
  return toStarted(await runVisitorCapability({ capability: goBackInPractice, sent }));
}

export function getReadyRoles({ locale, readyId }: { locale: SupportedLocale; readyId: string }) {
  const ready = READY_SITUATIONS.find(({ id }) => id === readyId);

  if (!ready) {
    return null;
  }

  const { goals, offer, person, story, title, wants, ...scene } = pickScene({
    page: getReadyPage(ready, locale).page,
    timesBefore: 0,
  });

  const { cues, hides, limit } = scene;

  return {
    answers: { goals, offer, person, story, title },
    plays: { cues, hides, limit, name: person.name, title, wants },
  };
}
