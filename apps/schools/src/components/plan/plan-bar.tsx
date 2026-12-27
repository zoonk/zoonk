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
  words: string;
};

function MainAction({
  actions,
  draft,
  onDone,
  page: { content, wait },
  schoolClass,
  seen,
  words,
}: Props) {
  const t = useExtracted();
  const nameTime = useTimeName(schoolClass.today);
  const { busyWith, time } = actions;

  if (seen?.may.read && seen.review?.state !== "approved") {
    return <ReaderActions actions={actions} onDone={onDone} words={words} />;
  }

  if (draft) {
    return (
      time && (
        <EnterButton busy={busyWith === "save"} disabled={busyWith !== null} onClick={actions.save}>
          {!content && wait?.kind === "notWritten"
            ? t({
                description:
                  "[button] Has a lesson about a topic written, and puts it on the class's calendar.",
                message: "Create this lesson",
              })
            : t({
                description:
                  "[button] Puts a class on the calendar. {when} is a day and time, such as Thursday at 9:00.",
                message: "Save to {when}",
                values: { when: nameTime(time) },
              })}
        </EnterButton>
      )
    );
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
    content &&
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

function hasAction({ actions, draft, page, schoolClass, seen }: Props): boolean {
  const isRead = seen !== null && seen.may.read && seen.review?.state !== "approved";

  const isOn =
    seen !== null && seen.may.change && page.content !== null && seen.day === schoolClass.today;

  const isSaved = draft !== null && actions.time !== null;
  return isRead || isSaved || isToSend({ schoolClass, seen }) || isOn;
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
