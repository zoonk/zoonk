import { getFeatureNames } from "@/components/marketing/marketing-names";
import { CheckItem } from "@/components/public/check-mark";
import {
  DISCLOSURE_ANSWER_CLASS,
  DISCLOSURE_LINK_CLASS,
  PublicDisclosure,
  renderHelpLink,
} from "@/components/public/public-disclosure";
import { QuestionsHeading } from "@/components/public/questions-heading";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { LegalLink } from "@zoonk/learner-web/i18n/navigation";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { ForViewer } from "./for-viewer";
import { keepNumbersWithWords } from "./plan-includes";
import { type PlusViewerState } from "./plus-plan";
import { getStudyBuddyAllowance } from "./study-buddy-allowance";

const PLUS_QUESTIONS_ID = "plus-questions";

function renderFairUseLink(chunks: ReactNode) {
  return (
    <LegalLink className={DISCLOSURE_LINK_CLASS} href="/terms#fair-use">
      {chunks}
    </LegalLink>
  );
}

function hasNoAccount(viewerState: PlusViewerState): boolean {
  return viewerState.status === "guest" || viewerState.status === "visitor";
}

async function FreePlanAnswer({ viewerState }: { viewerState?: PlusViewerState }) {
  const [t, features] = await Promise.all([getExtracted(), getFeatureNames()]);
  const limits = getFreePlanLimits();

  const renderLead = (reader: PlusViewerState) => (
    <p className={DISCLOSURE_ANSWER_CLASS}>
      {hasNoAccount(reader) && limits.guestLessons !== null
        ? t(
            "You can try {count, plural, one {# lesson} other {# lessons}} with no account. With a free account, you get:",
            { count: limits.guestLessons },
          )
        : t("Without Plus, you get:")}
    </p>
  );

  const items = [
    t("{count, plural, one {# goal} other {# goals}} at a time", {
      count: limits.activeGoals ?? 0,
    }),
    t(
      "{month, plural, one {# lesson} other {# lessons}} a month, across all your goals, exams included",
      { month: limits.lessonsPer30Days ?? 0 },
    ),
    await getStudyBuddyAllowance({
      per30Days: limits.tutorMessagesPer30Days,
      perDay: limits.tutorMessagesPerDay,
    }),
    t({
      description:
        "What a learner without Plus gets: they can add files of their own (notes, a syllabus) for a goal to study from. {count} is how many a day.",
      message: "Your own study material: {count, plural, one {# file} other {# files}} a day",
      values: { count: limits.uploadsPerDay ?? 0 },
    }),
    t({
      description:
        "What a learner without Plus gets: {feature} is the name of the speaking practice feature, such as “Conversation practice”.",
      message: "{feature}, with fewer calls than Plus",
      values: { feature: features["conversation-practice"].name },
    }),
  ];

  return (
    <div className="flex flex-col gap-3">
      <ForViewer render={renderLead} viewerState={viewerState} />

      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <CheckItem className={DISCLOSURE_ANSWER_CLASS} key={item}>
            {keepNumbersWithWords(item)}
          </CheckItem>
        ))}
      </ul>
    </div>
  );
}

/** The questions about paying, on pricing and the subscription page. */
export async function PlusQuestionItems({
  firstOpen = false,
  viewerState,
}: {
  /** Pricing opens "What's free?" so the whole free list shows without a tap. */
  firstOpen?: boolean;
  viewerState?: PlusViewerState;
}) {
  const [t, features] = await Promise.all([getExtracted(), getFeatureNames()]);

  return (
    <>
      <PublicDisclosure open={firstOpen} summary={t("What’s free?")}>
        <FreePlanAnswer viewerState={viewerState} />
      </PublicDisclosure>

      <PublicDisclosure summary={t("Is Plus really unlimited?")}>
        <p className={DISCLOSURE_ANSWER_CLASS}>
          {t.rich(
            "For normal study, yes. Lessons, goals and {tutor} only have limits that stop bots and automated tools. {calls} has daily and monthly limits, higher than on Free. <link>Read our fair use policy</link>.",
            {
              calls: features["conversation-practice"].name,
              link: renderFairUseLink,
              tutor: features["personal-tutor"].name,
            },
          )}
        </p>
      </PublicDisclosure>

      <PublicDisclosure summary={t("What happens if I cancel?")}>
        <p className={DISCLOSURE_ANSWER_CLASS}>
          {t({
            description:
              "“Back to free” means using Zoonk without paying again. Don't call it a “free plan” or use your language's word for the learner's study plan.",
            message:
              "You keep Plus until the end of the period you already paid for. Then you’re back to free, and your goals and progress stay with you.",
          })}
        </p>
      </PublicDisclosure>

      <PublicDisclosure summary={t("Can I get a refund?")}>
        <p className={DISCLOSURE_ANSWER_CLASS}>
          {t.rich(
            "<link>Write to us</link> and we’ll look into it. Purchases in the App Store or Google Play follow Apple’s or Google’s refund rules.",
            { link: renderHelpLink },
          )}
        </p>
      </PublicDisclosure>
    </>
  );
}

/** Speaking calls have daily and monthly limits, said honestly but never in minutes, on any plan. */
export async function PlusQuestions({
  className,
  titleClassName = "text-base font-semibold tracking-[-0.015em]",
  viewerState,
}: {
  className?: string;
  titleClassName?: string;
  viewerState?: PlusViewerState;
}) {
  return (
    <section aria-labelledby={PLUS_QUESTIONS_ID} className={cn("flex flex-col gap-4", className)}>
      <div className="flex flex-col gap-1">
        <QuestionsHeading
          id={PLUS_QUESTIONS_ID}
          lineClassName="text-sm"
          titleClassName={titleClassName}
        />
      </div>

      <div>
        <PlusQuestionItems viewerState={viewerState} />
      </div>
    </section>
  );
}
