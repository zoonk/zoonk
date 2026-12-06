"use client";

import { splitProfileFavorites } from "@zoonk/core/profile/questions/profile-favorites";
import {
  type ProfileQuestionView,
  type ProfileQuestionsView,
} from "@zoonk/core/profile/questions/profile-question-contract";
import { QUANTITY_UNIT_CLASS } from "@zoonk/ui/components/big-quantity";
import { buttonVariants } from "@zoonk/ui/components/button";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { RowPlus } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { useExtracted } from "next-intl";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import {
  NoticeCard,
  NoticeCardActions,
  NoticeCardContent,
  NoticeCardDescription,
} from "../_components/notice-card";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { LearnLink } from "../learn-link";
import { GroupTitle, QUESTION_ICONS, QuestionName } from "./about-you-names";
import { ABOUT_YOU_GROUPS, countAboutYouAnswers } from "./about-you-order";
import { type ProfileQuestion } from "./profile-draft";

export function aboutYouQuestionHref(question: ProfileQuestion): string {
  return `/settings/about-you/${question}`;
}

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

function QuestionRow({
  current,
  editable,
  question,
}: {
  current: boolean;
  editable: boolean;
  question: ProfileQuestionView;
}) {
  const summary = useSavedSummary(question);
  const Icon = QUESTION_ICONS[question.id];
  const open = summary === null;

  const body = (
    <>
      <ListRowLeading
        aria-hidden="true"
        className={cn("[&_svg]:size-4", open || !editable ? "text-faint" : "text-foreground")}
      >
        <Icon className={question.id === "work" ? "translate-y-[0.05em]" : undefined} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className={open || !editable ? "text-muted-foreground" : undefined}>
            <QuestionName question={question.id} />
          </ListRowTitle>
        </ListRowContent>
        {summary && (
          <ListRowTrailing className="max-w-[55%] font-sans">
            <span className="min-w-0 truncate">{summary}</span>
          </ListRowTrailing>
        )}
      </ListRowBody>
    </>
  );

  return editable ? (
    <ListRowLink
      current={current}
      end={open ? <RowPlus /> : undefined}
      href={aboutYouQuestionHref(question.id)}
    >
      {body}
    </ListRowLink>
  ) : (
    <ListRow>{body}</ListRow>
  );
}

function MemoryOffNotice() {
  const t = useExtracted();

  return (
    <NoticeCard>
      <NoticeCardContent>
        <NoticeCardDescription>{t("“Your day” and “For fun” need Memory.")}</NoticeCardDescription>
        <NoticeCardActions>
          <LearnLink
            className={buttonVariants({ size: "sm", variant: "outline" })}
            href="/settings/memory"
          >
            {t("Turn on Memory")}
          </LearnLink>
        </NoticeCardActions>
      </NoticeCardContent>
    </NoticeCard>
  );
}

function readoutUnit(chunks: React.ReactNode) {
  return <span className={QUANTITY_UNIT_CLASS}>{chunks}</span>;
}

/** How many questions have an answer, as a number over one cell per question. */
function AnsweredTally({ view }: { view: ProfileQuestionsView }) {
  const t = useExtracted();
  const { answered, total } = countAboutYouAnswers(view);

  return (
    <div className="flex flex-col gap-3" data-slot="about-you-tally">
      <p className="text-readout font-sans text-4xl">
        {t.rich({
          description:
            "About you's readout: how many of its questions the learner answered, such as “4 of 10 answered”; the words after the number show smaller.",
          message: "{answered, number} <rest>of {total, number} answered</rest>",
          values: { answered, rest: readoutUnit, total },
        })}
      </p>
      <MeterParts aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <MeterPart className={index < answered ? "bg-foreground/60" : undefined} key={index} />
        ))}
      </MeterParts>
    </div>
  );
}

export function AboutYouScreen({
  current = null,
  view,
}: {
  /** The question open beside the list. */
  current?: string | null;
  view: ProfileQuestionsView;
}) {
  return (
    <div className="flex flex-col gap-7" data-slot="about-you-screen">
      <AnsweredTally view={view} />
      {!view.memoryEnabled && <MemoryOffNotice />}

      {ABOUT_YOU_GROUPS.map((group) => (
        <PageSection aria-labelledby={`about-you-${group.id}`} key={group.id}>
          <PageSectionHeader>
            <PageSectionTitle id={`about-you-${group.id}`}>
              <GroupTitle group={group.id} />
            </PageSectionTitle>
          </PageSectionHeader>

          <ListGroup>
            {group.questions.map((id) => {
              const question = view.questions.find((item) => item.id === id);

              return (
                question && (
                  <QuestionRow
                    current={current === id}
                    editable={view.memoryEnabled || group.id === "learn"}
                    key={id}
                    question={question}
                  />
                )
              );
            })}
          </ListGroup>
        </PageSection>
      ))}
    </div>
  );
}
