"use client";

import { putAwayHomeCardAction } from "@/lib/dashboard/home-actions";
import { type HomeCard } from "@zoonk/core/brands/numbers/home-cards";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { startTransition, useOptimistic } from "react";
import { HomeCardPicture, type HomePictureCourse } from "./home-card-pictures";

function useCardWords(): Record<HomeCard, { href: string; title: string }> {
  const t = useExtracted();

  return {
    ai: {
      href: "/dashboard/settings/ai-tools",
      title: t({
        description:
          "What a company can do with its academy: connect the AI assistant it already uses, which then changes courses for it.",
        message: "Let your own AI run it",
      }),
    },
    jobs: { href: "/dashboard/jobs", title: t("Help people prepare for your jobs") },
    lessons: { href: "/dashboard/courses", title: t("Change any lesson") },
    problems: {
      href: "/dashboard/problems",
      title: t({
        description:
          "What a company can do with its academy: read which problems its customers bring most.",
        message: "See what people ask",
      }),
    },
    team: { href: "/dashboard/settings/team", title: t("Invite your team") },
  };
}

/** What else the company can do, each drawn from its own academy, until it does it or puts it away. */
export function HomeCards({
  cards: saved,
  courses,
  example,
}: {
  cards: readonly HomeCard[];
  courses: readonly HomePictureCourse[];
  /** What someone could bring, as the academy's own box suggests it. */
  example: string;
}) {
  const t = useExtracted();
  const words = useCardWords();

  const [cards, hide] = useOptimistic(saved, (shown, card: HomeCard) =>
    shown.filter((other) => other !== card),
  );

  if (cards.length === 0) {
    return null;
  }

  const putAway = (card: HomeCard) =>
    startTransition(async () => {
      hide(card);
      await safeAsync(() => putAwayHomeCardAction(card));
    });

  return (
    <PageSection className="max-w-5xl gap-5">
      <PageSectionTitle>{t("What else you can do")}</PageSectionTitle>
      <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const { href, title } = words[card];

          return (
            <li className="relative" key={card}>
              <LearnLink
                className="focus-visible:ring-ring/50 press flex flex-col gap-3 rounded-2xl outline-none [--press-scale:0.99] focus-visible:ring-[3px]"
                href={href}
              >
                <HomeCardPicture card={card} courses={courses} example={example} />
                <span className="pe-10 text-lg leading-snug font-semibold tracking-tight text-balance">
                  {title}
                </span>
              </LearnLink>
              <Button
                aria-label={t("Hide {title}", { title })}
                className="text-muted-foreground hit-area absolute inset-e-0 bottom-0"
                onClick={() => putAway(card)}
                size="icon-sm"
                variant="ghost"
              >
                <XIcon aria-hidden="true" />
              </Button>
            </li>
          );
        })}
      </ul>
    </PageSection>
  );
}
