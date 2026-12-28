"use client";

import { getNewPlanPath, getTeachPath } from "@/lib/school-paths";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useTimeName } from "./pick-time";
import { type PlanView, isToSend } from "./plan-parts";
import { type PlanActions } from "./use-plan-actions";

function ReaderActions({ actions, words, onDone }: Pick<Props, "actions" | "onDone" | "words">) {
  const t = useExtracted();
  const isBusy = actions.busyWith !== null;

  return (
    <>
      <Button
        disabled={isBusy || !words.trim()}
        onClick={() => actions.write({ onDone, state: "asked", words })}
        size="xl"
        variant="outline"
      >
        {t({
          description: "[button] Sends a plan back to its teacher with what to change.",
          message: "Ask for a change",
        })}
      </Button>
      <EnterButton
        busy={isBusy}
        onClick={() => actions.write({ onDone, state: "approved", words })}
      >
        {t({ description: "Someone read this plan and it's fine.", message: "Looks good" })}
      </EnterButton>
    </>
  );
}

type Props = Pick<PlanView, "draft" | "next" | "page" | "schoolClass" | "seen"> & {
  actions: PlanActions;
  /** After what was written is sent. */
  onDone: () => void;
  /** Asks which day it's for. */
  onPick: () => void;
  words: string;
};

function DraftAction({
  actions: { busyWith, save, time },
  onPick,
  page: { content, wait },
  schoolClass: { times, today },
}: Pick<Props, "actions" | "onPick" | "page" | "schoolClass">) {
  const t = useExtracted();
  const nameTime = useTimeName(today);

  const create =
    !content &&
    wait?.kind === "notWritten" &&
    t({
      description:
        "[button] Has a lesson about a topic written, and puts it on the class's calendar.",
      message: "Create this lesson",
    });

  if (!time) {
    return (
      times.length > 0 && <EnterButton onClick={onPick}>{create || t("Pick a day")}</EnterButton>
    );
  }

  return (
    <EnterButton busy={busyWith === "save"} disabled={busyWith !== null} onClick={() => save()}>
      {create ||
        t({
          description:
            "[button] Puts a class on the calendar. {when} is a day and time, such as Thursday at 9:00.",
          message: "Save to {when}",
          values: { when: nameTime(time) },
        })}
    </EnterButton>
  );
}

function MainAction({ actions, draft, onDone, onPick, page, schoolClass, seen, words }: Props) {
  const t = useExtracted();
  const { busyWith } = actions;

  if (seen?.may.read && seen.review?.state !== "approved") {
    return <ReaderActions actions={actions} onDone={onDone} words={words} />;
  }

  if (draft) {
    return <DraftAction actions={actions} onPick={onPick} page={page} schoolClass={schoolClass} />;
  }

  if (isToSend({ schoolClass, seen })) {
    return (
      <EnterButton busy={busyWith === "save"} disabled={busyWith !== null} onClick={actions.send}>
        {t({
          description: "[button] Sends a plan to whoever reads them before class.",
          message: "Send to be read",
        })}
      </EnterButton>
    );
  }

  return (
    seen?.may.change &&
    page.content &&
    seen.day === schoolClass.today && (
      <EnterLink href={getTeachPath(seen.id)}>
        {t({
          description: "[button] A teacher starts giving a class.",
          message: "Start the class",
        })}
      </EnterLink>
    )
  );
}

function hasAction({ draft, page, schoolClass, seen }: Props): boolean {
  const isRead = seen !== null && seen.may.read && seen.review?.state !== "approved";

  const isOn =
    seen !== null && seen.may.change && page.content !== null && seen.day === schoolClass.today;

  const canSave = draft !== null && schoolClass.times.length > 0;
  return isRead || canSave || isToSend({ schoolClass, seen }) || isOn;
}

/**
 * The page's one next step: save it, send it, say it looks good, or start it on its day. With none of those
 * left, whoever planned it takes it to their next class.
 */
export function PlanBar(props: Props) {
  const t = useExtracted();
  const { next, page } = props;

  if (hasAction(props)) {
    return (
      <BottomBar>
        <BottomBarActions>
          <MainAction {...props} />
        </BottomBarActions>
      </BottomBar>
    );
  }

  return (
    next && (
      <BottomBar>
        <BottomBarActions>
          <EnterLink
            href={getNewPlanPath({
              gradeKey: next.gradeKey,
              itemId: page.item.id,
              subjectId: next.classSubjectId,
              versionId: next.versionId,
            })}
          >
            {t({
              description: "[button] Plans a topic for a class. {name} is the class.",
              message: "Plan it for {name}",
              values: { name: next.className },
            })}
          </EnterLink>
        </BottomBarActions>
      </BottomBar>
    )
  );
}
