"use client";

import { type TestMaking } from "@/lib/tests/test-making";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { Button } from "@zoonk/ui/components/button";
import { FileTextIcon, ListIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { AddQuestionButton } from "./add-question-button";
import { DraftQuestions } from "./draft-questions";
import { PaperPreview } from "./print-test";

/** What a test asks, as a list to change or, for one on paper, as the page its students will get. */
export function DraftBody({
  assignmentId,
  making,
  onAdd,
  test: { minutes, questions, skillNames, title, way },
}: {
  assignmentId: string;
  /** Null for one whose questions are somebody else's to change. */
  making: TestMaking | null;
  onAdd: () => void;
  test: Pick<TestPage, "minutes" | "questions" | "skillNames" | "title" | "way">;
}) {
  const t = useExtracted();
  const [isOnPaper, setIsOnPaper] = useState(false);

  if (questions.length === 0) {
    return (
      making && (
        <div className="bg-muted/60 flex justify-center rounded-2xl p-10 lg:self-start">
          <AddQuestionButton isAlone onClick={onAdd} />
        </div>
      )
    );
  }

  const list = <DraftQuestions making={making} questions={questions} skillNames={skillNames} />;

  if (way !== "paper") {
    return list;
  }

  const Icon = isOnPaper ? ListIcon : FileTextIcon;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Button
        className="self-start"
        onClick={() => setIsOnPaper(!isOnPaper)}
        size="sm"
        variant="outline"
      >
        <Icon aria-hidden="true" data-icon="inline-start" />
        {isOnPaper ? t("See the questions") : t("See it on paper")}
      </Button>
      {isOnPaper ? (
        <PaperPreview
          assignmentId={assignmentId}
          key={[title, minutes, ...questions.map(({ id }) => id)].join(" ")}
        />
      ) : (
        list
      )}
    </div>
  );
}
