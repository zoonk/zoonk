"use client";

import { MAX_CHANGED_QUESTIONS } from "@zoonk/core/brands/courses/line-limits";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TheirChange } from "../changes/their-change";
import { type BlocksProps, ContentBlocks } from "./content-blocks";
import { type Edit, readText, takeTheirs } from "./content-paths";
import { toQuestionPlace } from "./draft-answers";
import { type LessonMissing } from "./draft-checks";
import { type QuestionView } from "./draft-views";
import { findUntold, isAbsent } from "./layout";
import { readPracticeBlocks } from "./practice-layout";
import { type AnswersEdit, SavedAnswers } from "./saved-answers";

function toName({ content }: QuestionView): string {
  return withoutBold(readText(content, ["question"]) || readText(content, ["statement"]));
}

function QuestionRow({
  isOpen,
  onToggle,
  view,
}: {
  isOpen: boolean;
  onToggle: () => void;
  view: QuestionView;
}) {
  const t = useExtracted();

  return (
    <ListRowButton aria-expanded={isOpen} chevron={false} onClick={onToggle}>
      <ListRowContent>
        <ListRowTitle>{toName(view) || t("New question")}</ListRowTitle>
      </ListRowContent>
      <FoldChevron />
    </ListRowButton>
  );
}

function OpenQuestion({
  answers,
  onDelete,
  onEdit,
  view,
  ...props
}: Pick<BlocksProps, "askFor" | "canEdit" | "language" | "missing" | "onEdit"> & {
  answers: AnswersEdit;
  onDelete: () => void;
  view: QuestionView;
}) {
  const t = useExtracted();
  const { conflicts, content, live } = view;
  const untold = findUntold(readPracticeBlocks(view), conflicts);

  const blocks = readPracticeBlocks(view).filter(
    (block) => !live || !isAbsent(block, live.content),
  );

  return (
    <div
      className="mt-1 mb-5 flex flex-col gap-4 rounded-2xl border p-5 leading-7 sm:p-7"
      lang={props.language}
    >
      {live?.picture && (
        // oxlint-disable-next-line next/no-img-element -- A stored lesson picture, already sized.
        <img alt="" className="w-full rounded-xl border" src={live.picture} />
      )}
      <ContentBlocks
        {...props}
        blocks={blocks}
        conflicts={conflicts}
        content={content}
        live={live?.content ?? null}
        onEdit={onEdit}
      />
      <SavedAnswers
        {...answers}
        hasBuddy={false}
        hidden={
          live && !view.isChanged ? { count: live.hiddenExplanations, placeId: live.id } : null
        }
        isOpened={false}
        isTyped={live?.isTyped ?? false}
        place={toQuestionPlace(view)}
      />
      {live && untold.length > 0 && props.canEdit && (
        <TheirChange onTake={() => onEdit(takeTheirs(live.content, untold))} />
      )}
      {view.isBack && (
        <p className="text-sm" data-their-change="" role="status">
          {t("Someone else changed this after you deleted it.")}
        </p>
      )}
      {props.canEdit && (
        <Button
          className="self-start"
          icon={<Trash2Icon aria-hidden="true" />}
          onClick={onDelete}
          variant="outline"
        >
          {t("Delete this question")}
        </Button>
      )}
    </div>
  );
}

/**
 * One question open at a time, besides what a refused Publish asks for, until it's closed, and what
 * someone else changed, until that's settled. Filling either in closes nothing.
 */
function useOpenQuestions({
  missingKey,
  refusals,
  theirs,
}: {
  missingKey: string | null;
  refusals: number;
  theirs: readonly string[];
}) {
  const [open, setOpen] = useState<readonly string[]>([]);
  const [seen, setSeen] = useState(0);
  const isRefused = refusals !== seen;
  const asked = isRefused && missingKey !== null ? [...theirs, missingKey] : theirs;

  if (isRefused) {
    setSeen(refusals);
  }

  if (asked.some((key) => !open.includes(key))) {
    setOpen([...new Set([...open, ...asked])]);
  }

  return {
    close: (key: string) => setOpen(open.filter((other) => other !== key)),
    open,
    openOne: (key: string) => setOpen([key]),
  };
}

/** What practice and review ask about the lesson, besides the questions its own screens ask. */
export function PracticeQuestions({
  answers,
  askFor,
  children,
  canEdit,
  language,
  missing,
  onAdd,
  onDelete,
  onEdit,
  refusals,
  room,
  views,
}: Pick<BlocksProps, "canEdit" | "language"> & {
  answers: Omit<AnswersEdit, "missing">;
  askFor: (view: QuestionView) => BlocksProps["askFor"];
  /** What review calls it all, above the questions. */
  children?: React.ReactNode;
  missing: LessonMissing | null;
  onAdd: () => string;
  onDelete: (view: QuestionView) => void;
  onEdit: (view: QuestionView, edit: Edit) => void;
  /** How many times Publish was refused, so each one shows what's missing. */
  refusals: number;
  /** How many more questions one press takes. */
  room: number;
  views: readonly QuestionView[];
}) {
  const t = useExtracted();

  const { close, open, openOne } = useOpenQuestions({
    missingKey: missing && "key" in missing ? missing.key : null,
    refusals,
    theirs: views
      .filter((view) => view.isBack || view.conflicts.length > 0)
      .map((view) => view.key),
  });

  if (views.length === 0 && !canEdit) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Practice questions")}</PageSectionTitle>
      {children}
      <div className="flex flex-col items-start gap-4">
        {views.length > 0 && (
          <ListGroup as="ul" className="w-full">
            {views.map((view) => {
              const lacks =
                missing?.kind === "practice" && missing.key === view.key ? missing.missing : null;

              const answer =
                missing?.kind === "answers" && missing.key === view.key ? missing.answer : null;

              const isOpen = open.includes(view.key);

              return (
                <li key={view.key}>
                  <QuestionRow
                    isOpen={isOpen}
                    onToggle={() => (isOpen ? close(view.key) : openOne(view.key))}
                    view={view}
                  />
                  {isOpen && (
                    <OpenQuestion
                      answers={{ ...answers, missing: answer }}
                      askFor={askFor(view)}
                      canEdit={canEdit && (room > 0 || view.isChanged)}
                      language={language}
                      missing={lacks}
                      onDelete={() => onDelete(view)}
                      onEdit={(edit) => onEdit(view, edit)}
                      view={view}
                    />
                  )}
                </li>
              );
            })}
          </ListGroup>
        )}
        {canEdit && room <= 0 && (
          <p className="text-muted-foreground text-sm">
            {t("That’s {count, number} questions changed. Publish them, then go on.", {
              count: MAX_CHANGED_QUESTIONS - room,
            })}
          </p>
        )}
        {canEdit && room > 0 && (
          <Button
            icon={<PlusIcon aria-hidden="true" />}
            onClick={() => openOne(onAdd())}
            size="lg"
            variant="outline"
          >
            {t({
              description: "[practice-question] Puts one more question in a lesson's practice.",
              message: "Add a question",
            })}
          </Button>
        )}
      </div>
    </PageSection>
  );
}
