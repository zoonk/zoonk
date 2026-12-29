"use client";

import { SKILL_TEST_TEXT_LIMIT } from "@zoonk/core/skill-tests/text-limit";
import { getLanguageName } from "@zoonk/utils/languages";
import { countWords } from "@zoonk/utils/string";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { QuestionActions, QuestionMainAction } from "../_components/question-actions";
import { QuestionTitle } from "../_components/question-title";
import { AnswersSaveError } from "../_components/save-error";
import { TaskBody } from "../_components/task-layout";
import { useAppLocale } from "../_utils/locale";
import { useOffline } from "../_utils/use-connection";
import { useTimeLeft } from "../_utils/use-time-left";
import { ReportProblemMenu } from "../feedback/content-feedback-menu";
import { WritingEditor } from "../writing/writing-editor";
import { SkillTestFrame } from "./skill-test-frame";
import { type SkillTestView } from "./skill-test-types";
import { useTextDraft } from "./use-text-draft";

export function SkillTestWriting({
  deadline,
  exitHref,
  onOver,
  onSave,
  onSend,
  view,
  writing,
}: {
  deadline: number | null;
  exitHref: string;
  /** The time ran out, with what was written already sent as it was. */
  onOver: () => void;
  onSave: (text: string) => Promise<boolean>;
  /** False when it didn't go through. */
  onSend: (text: string) => Promise<boolean>;
  view: SkillTestView;
  writing: NonNullable<SkillTestView["writing"]>;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const countId = useId();
  const offline = useOffline();
  const draft = useTextDraft({ id: view.id, save: onSave, saved: writing.text });
  const [failures, setFailures] = useState(0);
  const [sending, setSending] = useState(false);
  const { text } = draft;
  const count = countWords(text);
  const isWritten = count >= writing.words;

  const send = async () => {
    setSending(true);
    const isSent = await onSend(text);
    setSending(false);
    setFailures((failed) => (isSent ? 0 : failed + 1));
  };

  const sendLast = async () => {
    if (text.trim()) {
      await send();
    }

    onOver();
  };

  useTimeLeft({ deadline, onTimeUp: () => void sendLast() });

  return (
    <SkillTestFrame
      beforeExit={draft.beforeExit}
      deadline={deadline}
      exitHref={exitHref}
      fit="always"
      footer={
        <>
          {failures > 0 && !sending && (
            <AnswersSaveError failures={failures} onRetry={() => void send()} />
          )}
          <QuestionActions>
            <QuestionMainAction
              action="next"
              busy={sending}
              disabled={!isWritten}
              enter="off"
              onPress={() => void send()}
            />
          </QuestionActions>
        </>
      }
      footerNote={
        offline &&
        failures === 0 && (
          <p className="text-destructive-text" role="alert">
            {`${t("Connection lost")}. ${t({
              description: "After “Connection lost.”, while somebody writes a text in a test.",
              message: "Your text is kept on this device.",
            })}`}
          </p>
        )
      }
      headerEnd={<ReportProblemMenu label={t("Question options")} screen="skill-test" />}
      view={view}
    >
      <TaskBody className="min-h-0 gap-5 pb-4 [&_[data-slot=writing-editor]>div]:flex [&_[data-slot=writing-editor]>div]:items-end">
        <QuestionTitle>{writing.prompt}</QuestionTitle>
        <WritingEditor
          countId={countId}
          label={t("Your answer")}
          maxLength={SKILL_TEST_TEXT_LIMIT}
          onChange={draft.write}
          readOnly={sending}
          text={text}
        />
        <p className="text-muted-foreground -mt-3 font-mono text-xs tabular-nums" id={countId}>
          {isWritten
            ? t("{count, plural, one {# word} other {# words}}", { count })
            : [
                t({
                  description:
                    "Under a text somebody writes in a test: how many words it has so far, and the fewest it needs.",
                  message:
                    "{count, number} of at least {total, plural, one {# word} other {# words}}",
                  values: { count, total: writing.words },
                }),
                view.target.kind === "languageLevel" &&
                  getLanguageName({
                    targetLanguage: view.target.targetLanguage,
                    userLanguage: locale,
                  }),
              ]
                .filter(Boolean)
                .join(" · ")}
        </p>
      </TaskBody>
    </SkillTestFrame>
  );
}
