"use client";

import { splitProfileFavorites } from "@zoonk/core/profile/questions/profile-favorites";
import { type ProfileQuestionView } from "@zoonk/core/profile/questions/profile-question-contract";
import { RowPlus } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { useExtracted } from "next-intl";
import {
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { QUESTION_ICONS, QuestionName } from "./about-you-names";
import { type ProfileQuestion } from "./profile-draft";

function labelsOf(question: ProfileQuestionView, ids: readonly string[]): string[] {
  return ids.map((id) => question.options.find((option) => option.id === id)?.label ?? id);
}

/**
 * What's saved, short: conditions only count and the address form only says it's saved, so the
 * list is safe on a shared screen.
 */
function useSavedSummary(question: ProfileQuestionView): string | null {
  const t = useExtracted();
  const { picks, studies, text } = question.saved;

  if (picks.length === 0 && studies.length === 0 && text === "") {
    return question.status === "declined" ? t("Not shared") : null;
  }

  switch (question.id) {
    case "conditions":
      return t("{count, plural, one {# saved} other {# saved}}", { count: picks.length });
    case "addressForm":
      return t({
        description: "[item-status] An answer the learner saved, without showing it.",
        message: "Saved",
      });
    case "work":
      return text || labelsOf(question, picks).join(", ");
    case "studies":
      return studies
        .map((study) => study.subject ?? labelsOf(question, [study.field])[0])
        .join(", ");
    case "learningSupport":
      return labelsOf(question, picks).join(", ") || text;
    case "tools":
      return [...labelsOf(question, picks), ...splitProfileFavorites(text)].join(", ");
    case "watch":
    case "listen":
    case "play":
    case "read":
    case "activities":
      return [labelsOf(question, picks).join(", "), text].filter(Boolean).join(FACT_SEPARATOR);
    default:
      return question.id satisfies never;
  }
}

/** A question's mark and name, both quiet while it has no answer or can't change. */
export function QuestionLabel({
  children,
  muted,
  question,
}: {
  children?: React.ReactNode;
  muted: boolean;
  question: ProfileQuestion;
}) {
  const Icon = QUESTION_ICONS[question];

  return (
    <>
      <ListRowLeading
        aria-hidden="true"
        className={cn("[&_svg]:size-4", muted ? "text-faint" : "text-foreground")}
      >
        <Icon className={question === "work" ? "translate-y-[0.05em]" : undefined} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className={muted ? "text-muted-foreground" : undefined}>
            <QuestionName question={question} />
          </ListRowTitle>
        </ListRowContent>
        {children}
      </ListRowBody>
    </>
  );
}

export function QuestionRow({
  current,
  editable,
  question,
}: {
  current: boolean;
  editable: boolean;
  question: ProfileQuestionView;
}) {
  const summary = useSavedSummary(question);
  const open = summary === null;

  const body = (
    <QuestionLabel muted={open || !editable} question={question.id}>
      {summary && (
        <ListRowTrailing className="max-w-[55%] font-sans">
          <span className="min-w-0 truncate">{summary}</span>
        </ListRowTrailing>
      )}
    </QuestionLabel>
  );

  return editable ? (
    <ListRowLink
      current={current}
      end={open ? <RowPlus /> : undefined}
      href={`/settings/about-you/${question.id}`}
    >
      {body}
    </ListRowLink>
  ) : (
    <ListRow>{body}</ListRow>
  );
}
