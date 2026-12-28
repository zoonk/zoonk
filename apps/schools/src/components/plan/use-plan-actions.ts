"use client";

import {
  answerNewerPlanAction,
  answerPlanAction,
  changePlanAction,
  movePlanAction,
  planOwnVersionAction,
  removePlanAction,
  savePlansAction,
  sendPlansAction,
  undoPlanAction,
} from "@/lib/plan-actions";
import { getPlanPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type PlanTime, type PlanView } from "./plan-parts";
import { usePlanReasons } from "./use-plan-reasons";

type Doing = "ask" | "print" | "save";

type Place = { day: string; slot: number };

/** Puts the class on the calendar, as everybody has it or as they changed it for another class of theirs. */
function getSaving({
  draft,
  page: {
    item: { id: itemId },
    own,
    shared,
  },
  schoolClass: { classSubjectId },
  seen,
}: PlanView) {
  const gradeKey = seen?.gradeKey ?? draft?.gradeKey ?? null;
  const planId = seen ? seen.planId : (shared?.id ?? null);

  const plan = ({ day, slot }: Place) =>
    savePlansAction({ classSubjectId, gradeKey, plans: [{ day, itemId, planId, slot }] });

  return {
    plan,
    planDraft: ({ day, slot }: Place) =>
      own?.isUsed
        ? planOwnVersionAction({
            classSubjectId,
            day,
            gradeKey,
            itemId,
            slot,
            versionId: own.versionId,
          })
        : plan({ day, slot }),
  };
}

/** Everything the plan's page does. Each change names the plan that was drawn, never the one that's there now. */
export function usePlanActions(view: PlanView) {
  const { back, draft, page, schoolClass, seen } = view;
  const { item, newer } = page;
  const { classSubjectId } = schoolClass;
  const { plan, planDraft } = getSaving(view);
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange(usePlanReasons());
  const [time, setTime] = useState<PlanTime | null>(draft?.time ?? null);
  const [doing, setDoing] = useState<Doing>("save");
  const [isPrinting, setIsPrinting] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);

  const revision = seen?.revision ?? 0;
  const sessionId = seen?.id ?? "";
  const itemId = item.id;

  /** Another tab was first: the page then shows what's there now. */
  const orRefresh = <Answer extends { status: string }>(answer: Answer): Answer => {
    if ("reason" in answer && answer.reason === "changedElsewhere") {
      router.refresh();
    }

    return answer;
  };

  const saveDraft = (on: Place = time ?? { day: "", slot: 1 }) => planDraft(on);

  /** Saved first when it's still a draft, and then that's the page to be on, whatever the answer. */
  const askFor = async (said: string) => {
    if (seen) {
      return orRefresh(await changePlanAction({ revision, said, sessionId }));
    }

    const saved = await saveDraft();

    if (saved.status !== "ready") {
      return saved;
    }

    const {
      revisions: [first = 0],
      sessionIds: [id = ""],
    } = saved.data;

    const answer = await changePlanAction({ revision: first, said, sessionId: id });
    router.replace(getPlanPath(id));
    return answer;
  };

  const run = (what: Doing, act: () => void) => {
    setDoing(what);
    act();
  };

  return {
    answerNewer: (take: boolean) =>
      newer &&
      change(async () =>
        orRefresh(await answerNewerPlanAction({ planId: newer.planId, revision, sessionId, take })),
      ),
    ask: (said: string) => run("ask", () => change(() => askFor(said))),
    busyWith: pending ? doing : null,
    donePrinting: () => {
      setIsPrinting(false);

      if (savedId) {
        router.replace(getPlanPath(savedId));
      }
    },
    isPrinting,
    move: (to: PlanTime) => {
      if (seen) {
        run("save", () =>
          change(() => movePlanAction({ itemId, sessionId, to: { day: to.day, slot: to.slot } })),
        );
      } else {
        setTime(to);
      }
    },
    print: () => {
      if (!draft || !time) {
        setIsPrinting(true);
        return;
      }

      run("print", () =>
        change(() => saveDraft(), {
          onDone: ({ sessionIds: [id = null] }) => {
            setSavedId(id);
            setIsPrinting(true);
          },
        }),
      );
    },
    remove: () =>
      seen &&
      run("save", () =>
        change(() => removePlanAction({ itemId, sessionId }), {
          onDone: () => {
            showSuccessToast(t("Taken off the calendar"), {
              label: t("Undo"),
              onClick: () => change(() => plan(seen)),
            });

            router.replace(back.href);
          },
        }),
      ),
    /** `on`: the day they just picked, for a class nobody gave a timetable. */
    save: (on?: PlanTime) =>
      run("save", () =>
        change(() => saveDraft(on), {
          onDone: ({ sessionIds: [id] }) => {
            if (id) {
              router.replace(getPlanPath(id));
            }
          },
        }),
      ),
    send: () =>
      run("save", () =>
        change(() => sendPlansAction([{ classSubjectId, sessionIds: [sessionId] }])),
      ),
    time,
    undo: () =>
      run("ask", () =>
        change(async () => orRefresh(await undoPlanAction({ revision, sessionId }))),
      ),
    /** What whoever reads the plans says, or the teacher writes back with no state. */
    write: ({
      onDone,
      state,
      words,
    }: {
      onDone: () => void;
      state: "approved" | "asked" | null;
      words: string;
    }) =>
      seen &&
      run("save", () =>
        change(
          async () =>
            orRefresh(
              await answerPlanAction({
                read: { planId: seen.planId, revision },
                sessionId,
                state,
                words,
              }),
            ),
          { onDone },
        ),
      ),
  };
}

export type PlanActions = ReturnType<typeof usePlanActions>;
