"use client";

import { type WritingPrompt, type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { estimateWritingLines } from "@zoonk/core/exams/essays/writing-lines";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { countWords } from "@zoonk/utils/string";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Disclosure } from "../_components/disclosure";
import {
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { useWritingCount } from "./use-writing-length";
import { WritingMarkedText } from "./writing-text";

const questionBody = createOnDemand(() => import("./writing-question"));

export type AnsweredQuestion = { context: string | null; question: string };

/** Drawing a question takes the code, charts and math any exam can hold, which the result itself doesn't. */
function QuestionRow({ prompt, question }: { prompt: WritingPrompt; question: AnsweredQuestion }) {
  const t = useExtracted();
  const [asked, setAsked] = useState(false);
  const Body = questionBody.useModule({ enabled: asked })?.WritingQuestionBody;

  questionBody.useLoadAfterPage();

  const toggle = async (open: boolean) => {
    setAsked(open);

    if (open && !(await questionBody.load())) {
      setAsked(false);
      showErrorToast(t("That didn’t work. Try again in a moment."));
    }
  };

  return (
    <Disclosure
      busy={asked && !Body}
      icon={null}
      onOpenChange={(open) => void toggle(open)}
      open={asked && Boolean(Body)}
      title={t({ description: "[writing-prompt] The essay prompt.", message: "Question" })}
    >
      {Body && <Body question={{ ...question, writing: prompt }} />}
    </Disclosure>
  );
}

/**
 * The rows that close the full feedback: the question, the text with where the board stopped
 * reading, and where the answer is kept, which promises a rewrite only where one can start.
 */
export function WritingClosingRows({
  answersHref,
  grade,
  prompt,
  question,
  rewritable,
  text,
}: {
  answersHref?: string | null;
  grade: WritingResult;
  prompt: WritingPrompt;
  question?: AnsweredQuestion | null;
  rewritable: boolean;
  text: string;
}) {
  const t = useExtracted();

  const formatCount = useWritingCount();
  const unit = prompt.answerLength?.unit ?? "lines";

  const lines =
    grade.estimatedLines ??
    estimateWritingLines({ charactersPerLine: prompt.charactersPerLine, text });

  return (
    <>
      {question && <QuestionRow prompt={prompt} question={question} />}
      <Disclosure
        aside={formatCount({
          length: prompt.answerLength,
          unit,
          used: unit === "lines" ? lines : countWords(text),
        })}
        icon={null}
        title={t("Your text")}
      >
        <WritingMarkedText grade={grade} lines={prompt.lines} text={text} />
      </Disclosure>
      {answersHref && (
        <ListRowLink href={answersHref}>
          <ListRowContent>
            <ListRowTitle>{t("Your answers")}</ListRowTitle>
            {rewritable && (
              <ListRowDescription>
                {t("This feedback is saved here. Write again any time.")}
              </ListRowDescription>
            )}
          </ListRowContent>
        </ListRowLink>
      )}
    </>
  );
}
