import { getFeatureNames } from "@/components/marketing/marketing-names";
import { CheckItem } from "@/components/public/check-mark";
import { DISCLOSURE_LINK_CLASS, renderHelpLink } from "@/components/public/help-link";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { LegalLink } from "@zoonk/learner-web/i18n/navigation";
import { DISCLOSURE_ANSWER_CLASS, Disclosure } from "@zoonk/ui/components/disclosure";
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
      per30Days: limits.tutorMessagesPer30Days ?? 0,
      perDay: limits.tutorMessagesPerDay ?? 0,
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
    t({
      description:
        "What a learner without Plus gets: a page other people can open to read about their work. “zoonk.com/@” never changes; their username comes after it.",
      message: "A page about you, at zoonk.com/@ and your username",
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
      <Disclosure open={firstOpen} summary={t("What’s free?")}>
        <FreePlanAnswer viewerState={viewerState} />
      </Disclosure>

      <Disclosure summary={t("Is Plus really unlimited?")}>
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
      </Disclosure>

      <Disclosure summary={t("What happens if I cancel?")}>
        <p className={DISCLOSURE_ANSWER_CLASS}>
          {t({
            description:
              "“Back to free” means using Zoonk without paying again. Don't call it a “free plan” or use your language's word for the learner's study plan. “Your page” is the page other people open to read about the learner.",
            message:
              "You keep Plus until the end of the period you already paid for. Then you’re back to free. Your goals and progress stay with you, and your page stays at zoonk.com.",
          })}
        </p>
      </Disclosure>

      <Disclosure summary={t("Can I get a refund?")}>
        <p className={DISCLOSURE_ANSWER_CLASS}>
          {t.rich(
            "<link>Write to us</link> and we’ll look into it. Purchases in the App Store or Google Play follow Apple’s or Google’s refund rules.",
            { link: renderHelpLink },
          )}
        </p>
      </Disclosure>
    </>
  );
}

/** Speaking calls have daily and monthly limits, said honestly but never in minutes, on any plan. */
export async function PlusQuestions({
  className,
  viewerState,
}: {
  className?: string;
  viewerState?: PlusViewerState;
}) {
  const t = await getExtracted();

  return (
    <section aria-labelledby={PLUS_QUESTIONS_ID} className={cn("flex flex-col gap-4", className)}>
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold tracking-[-0.015em]" id={PLUS_QUESTIONS_ID}>
          {t("Common questions")}
        </h2>
        <p className="text-muted-foreground text-sm">
          {t.rich("Still have questions? <link>Ask us</link>.", { link: renderHelpLink })}
        </p>
      </div>

      <div>
        <PlusQuestionItems viewerState={viewerState} />
      </div>
    </section>
  );
}
