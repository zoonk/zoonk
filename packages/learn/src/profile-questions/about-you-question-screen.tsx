"use client";

import {
  type ProfileAnswerInput,
  type ProfileQuestionView,
} from "@zoonk/core/profile/questions/profile-question-contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { EnterButton } from "../_components/enter-button";
import {
  PageHeader,
  PageHeaderContent,
  PageSubtitle,
  PageTitle,
  SECTION_SUBPAGE_HEADER_CLASS,
  SECTION_SUBPAGE_TITLE_CLASS,
} from "../_components/page";
import { CLEAR_OF_PINNED_ACTIONS_CLASS } from "../_components/pinned-actions";
import { useChangeSaveFailed } from "../_components/save-error";
import { usePendingSender } from "../_utils/use-pending-sender";
import {
  type ProfileQuestion,
  declineProfileQuestion,
  toProfileDraft,
  toProfileInput,
  toSentDraft,
} from "./profile-draft";
import { ProfileQuestionBody } from "./profile-question-body";
import { useProfileQuestionDescription, useProfileQuestionTitle } from "./profile-question-copy";

const QUESTION_COLUMN_CLASS = "flex flex-col gap-6";

/** The question's own title and description: fixed words, so they show before the answer loads. */
function QuestionHeader({ question }: { question: ProfileQuestion }) {
  const title = useProfileQuestionTitle(question);
  const description = useProfileQuestionDescription(question, "settings");

  return (
    <PageHeader>
      <PageHeaderContent className={SECTION_SUBPAGE_HEADER_CLASS}>
        <PageTitle className={cn(SECTION_SUBPAGE_TITLE_CLASS, "outline-none")} tabIndex={-1}>
          {title}
        </PageTitle>
        {description && <PageSubtitle>{description}</PageSubtitle>}
      </PageHeaderContent>
    </PageHeader>
  );
}

/**
 * The question's real header over a block for its answers, so nothing above the answers moves
 * when they load. Without `question`, bars sized to a one-line title and description.
 */
export function AboutYouQuestionSkeleton({
  question = null,
}: {
  question?: ProfileQuestion | null;
}) {
  return (
    <div className={QUESTION_COLUMN_CLASS}>
      {question ? (
        <QuestionHeader question={question} />
      ) : (
        <PageHeader>
          <PageHeaderContent className={cn("flex-1", SECTION_SUBPAGE_HEADER_CLASS)}>
            <div className={cn("text-title", SECTION_SUBPAGE_TITLE_CLASS)}>
              <Skeleton className="h-lh w-3/4" />
            </div>
            <PageSubtitle>
              <Skeleton className="h-5 w-full" />
            </PageSubtitle>
          </PageHeaderContent>
        </PageHeader>
      )}

      <Skeleton className="h-64 rounded-lg" />
    </div>
  );
}

export function AboutYouQuestionScreen({
  canSkip = false,
  memoryEnabled,
  onSave,
  question,
}: {
  /** The learner was asked here, rather than opening it themselves. */
  canSkip?: boolean;
  memoryEnabled: boolean;
  /** Resolves whether it saved; the host leaves the page once it has. */
  onSave: (input: ProfileAnswerInput) => Promise<boolean>;
  question: ProfileQuestionView;
}) {
  const t = useExtracted();
  const title = useProfileQuestionTitle(question.id);
  const [draft, setDraft] = useState(() => toProfileDraft(question));
  const saveFailed = useChangeSaveFailed();
  const [isPending, startTransition] = useTransition();
  const [sender, setSender] = usePendingSender<"save" | "skip">(isPending);
  const formId = useId();

  // As in onboarding, Skip is the answer that declines, so no option says the same.
  const from = canSkip ? "onboarding" : "settings";
  const input = toProfileInput({ draft, from, memoryEnabled, question });

  const send = (by: "save" | "skip", answer: ProfileAnswerInput) => {
    setSender(by);

    startTransition(async () => {
      const { data: saved } = await safeAsync(() => onSave(answer));

      if (!saved) {
        saveFailed();
      }
    });
  };

  return (
    <>
      <form
        className={cn(QUESTION_COLUMN_CLASS, CLEAR_OF_PINNED_ACTIONS_CLASS)}
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();

          if (!input || isPending) {
            return;
          }

          // The screen keeps its state after saving, so it shows what was saved.
          setDraft(toSentDraft({ draft, question }));

          send("save", input);
        }}
      >
        <QuestionHeader question={question.id} />

        <ProfileQuestionBody
          draft={draft}
          from={from}
          label={title}
          memoryEnabled={memoryEnabled}
          onChange={setDraft}
          question={question}
        />
      </form>

      <BottomBar>
        <BottomBarActions>
          {canSkip && (
            <Button
              busy={sender === "skip"}
              disabled={isPending}
              focusableWhenDisabled
              onClick={() => send("skip", declineProfileQuestion(question.id))}
              size="xl"
              variant="outline"
            >
              {t("Skip")}
            </Button>
          )}
          <EnterButton
            busy={sender === "save"}
            disabled={!input || isPending}
            form={formId}
            type="submit"
          >
            {t("Save")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
