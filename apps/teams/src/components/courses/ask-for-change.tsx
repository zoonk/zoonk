"use client";

import { useChange } from "@/components/use-change";
import { changeInWordsAction } from "@/lib/actions/training-actions";
import { getDraftPath } from "@/lib/training-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost, useWritingPrice } from "./writing-price";

/** As many as core takes, whoever writes it. */
export const MAX_CHANGE_WORDS = 400;

type Asked = {
  company: string;
  cost: WritingCost;
  /** Already typed when it opens, and the course opens once it's asked. */
  draft?: string;
  /** The one to write again. Without it, the closest to what they say. */
  lessonId?: string;
  trainingId: string;
};

export function useAskWords() {
  const t = useExtracted();

  return {
    label: t("What should it say?"),
    placeholder: t("Say what to do if they don’t remember the day"),
  };
}

export function useAskLabel(): string {
  const t = useExtracted();

  return t({
    description:
      "A button. Has a course changed by saying what to change. A lesson is written again for them.",
    message: "Ask for a change",
  });
}

/** Changes a course in somebody's own words: what they type is one more thing it has to say. */
export function AskForChangeSheet({
  company,
  cost,
  draft,
  lessonId,
  onClose,
  opensCourse = false,
  title,
  trainingId,
}: Asked & {
  onClose: () => void;
  /** The course opens once it's asked, from a page that isn't its own. */
  opensCourse?: boolean;
  title: string;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const { change } = useChange();
  const { push } = useRouter();

  return (
    <EditTextDialog
      {...useAskWords()}
      action={t({
        description: "A button. Has AI write a lesson again, with what somebody asked for in it.",
        message: "Write it again",
      })}
      description={t({
        description:
          "Under “Ask for a change”: AI writes the closest lesson again. {price} is a price, such as About $0.60.",
        message: "We’ll write the lesson about it again. {price}.",
        values: { price: toPrice(1) },
      })}
      draft={draft}
      maxLength={MAX_CHANGE_WORDS}
      multiline
      onClose={onClose}
      onSave={async (words) => {
        const asked = await changeInWordsAction(company, { lessonId, trainingId, words });

        if (asked.status !== "ready") {
          change(async () => asked, { refusals });
        } else if (opensCourse) {
          push(getDraftPath({ company, trainingId }));
        }

        return asked.status === "ready";
      }}
      title={title}
      value=""
    />
  );
}

/** On a course's own page. */
export function AskForChange(asked: Omit<Asked, "draft" | "lessonId">) {
  const label = useAskLabel();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setIsOpen(true)} variant="outline">
        {label}
      </Button>
      {isOpen && <AskForChangeSheet {...asked} onClose={() => setIsOpen(false)} title={label} />}
    </>
  );
}

/** Beside what's hard for the people who take a course: its sentence is already typed. */
export function ExplainBetter({
  about,
  ...asked
}: Omit<Asked, "draft" | "lessonId"> & { about: string }) {
  const t = useExtracted();
  const title = useAskLabel();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setIsOpen(true)} size="sm" variant="outline">
        {t({
          description:
            "A button. Beside a subject most people who took a course get wrong: has its lesson written again.",
          message: "Explain it better",
        })}
      </Button>
      {isOpen && (
        <AskForChangeSheet
          {...asked}
          draft={t({
            description:
              "Already typed in the box that asks for a change to a course. {subject} is what most people get wrong.",
            message: "Explain this better, with one more example: {subject}",
            values: { subject: about },
          })}
          onClose={() => setIsOpen(false)}
          opensCourse
          title={title}
        />
      )}
    </>
  );
}
