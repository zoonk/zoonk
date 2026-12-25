"use client";

import { type AskedFor } from "@zoonk/core/brands/courses/saved-answer";
import { type TutorFigureView } from "@zoonk/core/lesson-questions/teaching-change-contract";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { FigureBody } from "@zoonk/player/lesson/steps/figure-body";
import { Button } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Suspense, useId } from "react";
import { usePublish } from "../changes/use-publish";
import {
  type AnswerPlace,
  type AnswerView,
  addExplanation,
  deleteAnswer,
  viewAnswers,
  writeAnswer,
} from "./draft-answers";
import { type LessonDraft } from "./draft-schema";
import { EditableLine } from "./editable-line";
import { useLessonActions } from "./lesson-actions";
import { LessonWords } from "./lesson-words";
import { useHintWords } from "./use-hint-words";
import { useStaysOpen } from "./use-stays-open";

export type AnswersEdit = {
  canEdit: boolean;
  draft: LessonDraft;
  language: string;
  /** The one with only one of its two sides written, which keeps the lesson from going live. */
  missing: string | null;
  update: (write: (draft: LessonDraft) => LessonDraft) => void;
};

function useAskedWords(): (asked: AskedFor) => string {
  const t = useExtracted();

  return (asked) => {
    if (asked.kind === "answer") {
      return t("When someone answers “{answer}”", { answer: asked.words });
    }

    return {
      deeper: t("When someone taps “Explain in more detail”"),
      example: t("When someone taps “Give me another example”"),
      simpler: t("When someone taps “Explain it more simply”"),
    }[asked.suggestion];
  };
}

function AnswerRow({
  canEdit,
  language,
  missing,
  place,
  update,
  view,
}: Omit<AnswersEdit, "draft"> & { place: AnswerPlace; view: AnswerView }) {
  const t = useExtracted();
  const hints = useHintWords();
  const toWords = useAskedWords();
  const { asked, isChanged, isNew, key, live, text, theirs } = view;
  const isMissing = missing === key;

  if (!canEdit) {
    return (
      <>
        <p className="text-sm font-medium">{toWords(asked)}</p>
        <LessonWords as="text" language={language} text={text} />
      </>
    );
  }

  return (
    <>
      {isNew && asked.kind === "answer" ? (
        <EditableLine
          hint={t("A wrong answer someone may type")}
          isChanged
          isMissing={isMissing && asked.words.trim() === ""}
          language={language}
          line={{ role: "answer", text: asked.words }}
          onChange={(words) => update((draft) => writeAnswer(draft, { place, view }, { words }))}
        />
      ) : (
        <p className="text-sm font-medium">{toWords(asked)}</p>
      )}
      <EditableLine
        hint={asked.kind === "buddy" ? hints.buddyAnswer : hints.wrongReason}
        isChanged={isChanged}
        isMissing={isMissing && text.trim() === ""}
        language={language}
        line={{ role: "text", text }}
        onChange={(next) => update((draft) => writeAnswer(draft, { place, view }, { text: next }))}
        theirs={theirs}
        tools={
          isNew || text !== ""
            ? { onDelete: () => update((draft) => deleteAnswer(draft, { place, view })) }
            : undefined
        }
        was={live ?? ""}
      />
    </>
  );
}

function Drawing({
  drawing: { content, id },
  onDelete,
}: {
  drawing: TutorFigureView;
  onDelete?: () => void;
}) {
  const t = useExtracted();
  const labelId = useId();

  return (
    content && (
      <li className="flex flex-col items-start gap-3">
        <p className="text-sm font-medium" id={labelId}>
          {t("What the buddy drew when someone asked")}
        </p>
        <Suspense fallback={<Skeleton className="h-40 w-full rounded-xl" />}>
          <div className="w-full" id={id}>
            <FigureBody content={content} labelId={labelId} />
          </div>
        </Suspense>
        {onDelete && (
          <Button
            icon={<Trash2Icon aria-hidden="true" />}
            onClick={onDelete}
            size="sm"
            variant="outline"
          >
            {t("Delete this drawing")}
          </Button>
        )}
      </li>
    )
  );
}

/** What people typed isn't the team's to read, so these are only counted. */
function HiddenExplanations({
  canEdit,
  count,
  placeId,
}: {
  canEdit: boolean;
  count: number;
  placeId: string;
}) {
  const t = useExtracted();
  const actions = useLessonActions();
  const { publish, publishing } = usePublish(actions);

  return (
    <li className="flex flex-col items-start gap-3">
      <p className="text-sm font-medium">
        {t(
          "{count, plural, one {# more, for an answer someone typed} other {# more, for answers people typed}}",
          { count },
        )}
      </p>
      {canEdit && (
        <Button
          busy={publishing}
          icon={<Trash2Icon aria-hidden="true" />}
          onClick={() =>
            publish({
              isForGood: true,
              message: t("Deleted"),
              save: () => actions.deleteExplanations(placeId),
            })
          }
          size="sm"
          variant="outline"
        >
          {t("{count, plural, one {Delete it} other {Delete them}}", { count })}
        </Button>
      )}
    </li>
  );
}

/**
 * What people get back on a screen or a question: the buddy's ready answers, why a wrong answer
 * someone typed is wrong, and what the buddy drew. It's the same for everyone.
 */
export function SavedAnswers({
  drawings,
  hasBuddy,
  hidden,
  isOpened,
  isTyped,
  place,
  ...edit
}: AnswersEdit & {
  drawings?: readonly TutorFigureView[];
  /** The buddy helps here, so its three answers have their places. */
  hasBuddy: boolean;
  /** The live screen or question our AI explained typed answers on, and how many. */
  hidden?: { count: number; placeId: string } | null;
  /** They asked for it from the screen's menu, so it's in sight. */
  isOpened: boolean;
  isTyped: boolean;
  place: AnswerPlace;
}) {
  const t = useExtracted();
  const { canEdit, draft, missing, update } = edit;
  const written = viewAnswers({ draft, place, withBlanks: false });
  const views = viewAnswers({ draft, place, withBlanks: canEdit && hasBuddy });
  const shown = (drawings ?? []).filter(({ id }) => !draft.deletedDrawings.includes(id));
  const hiddenCount = hidden?.count ?? 0;
  const count = written.length + shown.length + hiddenCount;
  const isMissing = views.some(({ key }) => key === missing);

  const isShown = count > 0 || isOpened || (canEdit && isTyped);
  const [isInSight] = useStaysOpen(isShown && (isOpened || isMissing || count === 0) && 1);

  if (!isShown) {
    return null;
  }

  const list = (
    <div className="flex flex-col items-start gap-5 px-2 pt-4 pb-2">
      <ul className="flex w-full flex-col gap-5">
        {views.map((view) => (
          <li className="flex min-w-0 flex-col gap-1.5 wrap-anywhere" key={view.key}>
            <AnswerRow {...edit} place={place} view={view} />
          </li>
        ))}
        {shown.map((drawing) => (
          <Drawing
            drawing={drawing}
            key={drawing.id}
            onDelete={
              canEdit
                ? () =>
                    update((current) => ({
                      ...current,
                      deletedDrawings: [...current.deletedDrawings, drawing.id],
                    }))
                : undefined
            }
          />
        ))}
        {hidden && hiddenCount > 0 && <HiddenExplanations canEdit={canEdit} {...hidden} />}
      </ul>
      {canEdit && isTyped && (
        <Button
          className="text-muted-foreground"
          edge="start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => update((current) => addExplanation(current, place.id))}
          variant="ghost"
        >
          {t("Explain a wrong answer")}
        </Button>
      )}
    </div>
  );

  return isInSight ? (
    <div className="-mt-2 border-t">{list}</div>
  ) : (
    <QuietDisclosure
      label={t("{count, plural, one {# saved answer} other {# saved answers}}", { count })}
    >
      {list}
    </QuietDisclosure>
  );
}
