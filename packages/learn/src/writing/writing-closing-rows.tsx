"use client";

import { type WritingPrompt, type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { estimateWritingLines } from "@zoonk/core/exams/essays/writing-lines";
import { useExtracted } from "next-intl";
import { Disclosure } from "../_components/disclosure";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { WritingQuestionBody } from "./writing-question";
import { WritingMarkedText } from "./writing-text";

export type AnsweredQuestion = { context: string | null; question: string };

/** What the learner already knows, folded: the question and their text. Then where past answers are. */
export function WritingClosingRows({
  answersHref,
  grade,
  prompt,
  question,
  reopened,
  text,
}: {
  answersHref?: string | null;
  grade: WritingResult;
  prompt: WritingPrompt;
  question?: AnsweredQuestion | null;
  reopened: boolean;
  text: string;
}) {
  const t = useExtracted();

  const used =
    grade.estimatedLines ??
    estimateWritingLines({ charactersPerLine: prompt.charactersPerLine, text });

  return (
    <ListGroup className="border-border border-t">
      {question && (
        <Disclosure
          icon={null}
          title={t({ description: "[writing-prompt] The essay prompt.", message: "Question" })}
        >
          <WritingQuestionBody question={{ ...question, writing: prompt }} />
        </Disclosure>
      )}
      <Disclosure
        aside={
          prompt.lines === null
            ? t("{count, plural, one {about # line} other {about # lines}}", { count: used })
            : t("about {used} of {lines} lines", {
                lines: String(prompt.lines),
                used: String(used),
              })
        }
        icon={null}
        title={t("Your text")}
      >
        <WritingMarkedText grade={grade} lines={prompt.lines} text={text} />
      </Disclosure>
      {answersHref && (
        <ListRowLink href={answersHref}>
          <ListRowContent>
            <ListRowTitle>{t("Your answers")}</ListRowTitle>
            {!reopened && (
              <ListRowDescription>
                {t("This feedback is saved here. Write again any time.")}
              </ListRowDescription>
            )}
          </ListRowContent>
        </ListRowLink>
      )}
    </ListGroup>
  );
}
