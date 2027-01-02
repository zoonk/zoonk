"use client";

import { type TestMaking } from "@/lib/tests/test-making";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Door, Doors } from "../look/doors";
import { AddQuestion } from "./add-question";
import { DraftQuestions } from "./draft-questions";
import { EMPTY_QUESTION } from "./own-question-form";
import { OwnQuestionSheet } from "./own-question-sheet";
import { PaperPreview } from "./print-test";

/** Nothing is asked yet: the two ways to a question are the page. */
function NoQuestions({
  hasLessons,
  isHeard,
  onFind,
  onWrite,
}: {
  hasLessons: boolean;
  isHeard: boolean;
  onFind: () => void;
  onWrite: () => void;
}) {
  const t = useExtracted();

  return (
    <Doors>
      {!isHeard && (
        <Door
          kind="writing"
          open={{ onClick: onWrite }}
          title={t({
            description: "[button] A teacher writes a question for a test.",
            message: "Write a question",
          })}
        />
      )}
      {hasLessons && (
        <Door
          open={{ onClick: onFind }}
          picture={getSticker("magnifying glass")}
          title={t({
            description: "[button] A teacher picks one of Zoonk's questions for a test.",
            message: "Find one of ours",
          })}
        />
      )}
    </Doors>
  );
}

/** What a test asks, as a list to change or as the page its students will get. */
export function DraftBody({
  assignmentId,
  isOnPaper,
  making,
  test: { hasLessons, isHeard, minutes, questions, skillNames, title },
}: {
  assignmentId: string;
  isOnPaper: boolean;
  /** Null for one whose questions are somebody else's to change. */
  making: TestMaking | null;
  test: Pick<TestPage, "hasLessons" | "isHeard" | "minutes" | "questions" | "skillNames" | "title">;
}) {
  const t = useExtracted();

  // For who doesn't read yet there's one way to a question, so a test with none opens on it.
  const [adding, setAdding] = useState<"find" | "write" | null>(
    isHeard && hasLessons && questions.length === 0 ? "find" : null,
  );

  const close = () => setAdding(null);

  if (isOnPaper) {
    return (
      <PaperPreview
        assignmentId={assignmentId}
        key={[title, minutes, ...questions.map(({ id }) => id)].join(" ")}
      />
    );
  }

  return (
    <div className="min-w-0">
      {questions.length > 0 && (
        <DraftQuestions making={making} questions={questions} skillNames={skillNames} />
      )}
      {making && questions.length > 0 && (
        <button
          className="border-border/60 hover:bg-muted/50 focus-visible:ring-ring/50 flex min-h-12 w-full items-center gap-1 rounded-b-lg border-t py-3 text-start font-medium outline-none focus-visible:ring-[3px]"
          onClick={() => setAdding("find")}
          type="button"
        >
          <span className="w-8 shrink-0">
            <PlusIcon aria-hidden="true" className="text-muted-foreground size-4" />
          </span>
          {t({
            description: "[test-question] Puts one more question in a test.",
            id: "addTestQuestion",
            message: "Add a question",
          })}
        </button>
      )}
      {making && questions.length === 0 && (
        <NoQuestions
          hasLessons={hasLessons}
          isHeard={isHeard}
          onFind={() => setAdding("find")}
          onWrite={() => setAdding("write")}
        />
      )}
      {making && adding === "find" && (
        <AddQuestion hasLessons={hasLessons} isHeard={isHeard} making={making} onClose={close} />
      )}
      {making && adding === "write" && (
        <OwnQuestionSheet draft={EMPTY_QUESTION} making={making} onClose={close} skillId={null} />
      )}
    </div>
  );
}
