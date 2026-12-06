"use client";

import { type TutorToolOffer } from "@zoonk/core/lesson-questions/tutor-tool-offer-contract";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import {
  BrainIcon,
  ChartColumnIcon,
  MicIcon,
  NotebookTextIcon,
  PlusIcon,
  SparklesIcon,
} from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { KindDot } from "../_components/kind-tile";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
import { SubjectIcon } from "../syllabus/subject-icon";
import { OfferAction, OfferCard, OfferLink, OfferTile, usePracticeVerb } from "./tutor-offer-card";

type Offer<Kind extends TutorToolOffer["kind"]> = Extract<TutorToolOffer, { kind: Kind }>;

function CatalogCourseRow({
  course,
  href,
}: {
  course: NonNullable<Offer<"startGoal">["course"]>;
  href: string;
}) {
  const t = useExtracted();

  return (
    <div className="border-foreground/10 flex flex-col gap-1 border-t pt-3">
      <p className="text-muted-foreground text-xs">{t("A ready course in the catalog")}</p>
      <LearnLink
        className="hover:bg-muted/50 focus-visible:ring-ring/50 -mx-2 flex items-center gap-3 rounded-xl px-2 py-2 outline-none focus-visible:ring-[3px]"
        href={href}
      >
        <SubjectIcon imageUrl={course.imageUrl} size="md" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-reading font-medium">{course.title}</span>
          {course.description && (
            <span className="text-muted-foreground text-compact line-clamp-2">
              {course.description}
            </span>
          )}
        </span>
        <RowChevron />
      </LearnLink>
    </div>
  );
}

/** Its press sends the learner's words to goal setup, which opens already reading them. */
export function StartGoalOffer({
  courseHref,
  offer,
  onStart,
}: {
  courseHref: (course: { brandSlug: string; slug: string }) => string;
  offer: Offer<"startGoal">;
  onStart: (goal: string) => void;
}) {
  const t = useExtracted();
  const locked = offer.access === "plusRequired";

  return (
    <OfferCard
      description={offer.topic ? t("New goal") : t("“{goal}”", { goal: offer.goal })}
      tile={
        <OfferTile>
          <PlusIcon />
        </OfferTile>
      }
      title={offer.topic ?? t("Start a new goal")}
    >
      <OfferAction
        gate={locked ? t("Starting another goal needs a subscription") : null}
        onPress={() => onStart(offer.goal)}
        variant="default"
      >
        {t("Build my plan")}
      </OfferAction>

      {offer.course && (
        <CatalogCourseRow
          course={offer.course}
          href={courseHref({ brandSlug: offer.course.brandSlug, slug: offer.course.slug })}
        />
      )}
    </OfferCard>
  );
}

export function EssayOffer({ href, offer }: { href: string; offer: Offer<"essay"> }) {
  const t = useExtracted();
  const locked = offer.access === "plusRequired";

  const descriptions: Record<Offer<"essay">["cadence"], string> = {
    biweekly: t({
      description: "Describes how often essay practice comes in the learner's plan.",
      message: "Practiced every other week in your plan, each draft graded.",
    }),
    finalWeeks: t({
      description: "Describes how often essay practice comes in the learner's plan.",
      message: "Practiced in the final weeks before the exam, each draft graded.",
    }),
    weekly: t({
      description: "Describes how often essay practice comes in the learner's plan.",
      message: "Practiced every week in your plan, each draft graded.",
    }),
  };

  return (
    <OfferCard
      description={descriptions[offer.cadence]}
      tile={
        <OfferTile>
          <KindDot kind="essay" />
        </OfferTile>
      }
      title={offer.subject}
    >
      <OfferAction gate={locked ? t("Essay practice needs a subscription") : null} href={href}>
        {t("Open")}
      </OfferAction>
    </OfferCard>
  );
}

export function MistakesOffer({ href, offer }: { href: string; offer: Offer<"mistakes"> }) {
  const t = useExtracted();

  return (
    <OfferCard
      description={t(
        "{count, plural, one {# mistake to fix, with practice that brings it back.} other {# mistakes to fix, with practice that brings each one back.}}",
        { count: offer.open },
      )}
      tile={
        <OfferTile>
          <KindDot kind="mistakes" />
        </OfferTile>
      }
      title={t("Mistakes notebook")}
    >
      <OfferLink href={href}>{t("Open")}</OfferLink>
    </OfferCard>
  );
}

export function PronunciationOffer({
  href,
  offer,
}: {
  href: string;
  offer: Offer<"pronunciation">;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const practice = usePracticeVerb();

  return (
    <OfferCard
      description={format.list(offer.words, { type: "conjunction" })}
      tile={
        <OfferTile className="text-warning">
          <MicIcon />
        </OfferTile>
      }
      title={t("{count, plural, one {Say # word again} other {Say # words again}}", {
        count: offer.count,
      })}
    >
      <OfferLink href={href}>{practice}</OfferLink>
    </OfferCard>
  );
}

export function PlaceOffer({
  href,
  kind,
}: {
  href: string;
  kind: Offer<"logbook" | "memory" | "stats">["kind"];
}) {
  const t = useExtracted();

  const places = {
    logbook: {
      description: t("What you did this week next to the last, and what comes next."),
      icon: <NotebookTextIcon />,
      title: t("Logbook"),
    },
    memory: {
      description: t("See, correct or delete what your buddy remembers about you."),
      icon: <BrainIcon />,
      title: t("Memory"),
    },
    stats: {
      description: t("Energy, belt, right answers and when you study best."),
      icon: <ChartColumnIcon />,
      title: t("Statistics"),
    },
  } satisfies Record<typeof kind, { description: string; icon: React.ReactNode; title: string }>;

  const place = places[kind];

  return (
    <OfferCard
      description={place.description}
      tile={<OfferTile>{place.icon}</OfferTile>}
      title={place.title}
    >
      <OfferLink href={href}>{t("Open")}</OfferLink>
    </OfferCard>
  );
}

export function PlusOffer({ offer }: { offer: Offer<"plus"> }) {
  const t = useExtracted();
  const routes = useLearnRoutes();

  return (
    <OfferCard
      description={
        offer.subscribed ? t("Your plan and its billing.") : t("What it includes and its price.")
      }
      tile={
        <OfferTile>
          <SparklesIcon />
        </OfferTile>
      }
      title={t("Subscription")}
    >
      <OfferLink href={routes.upgrade}>{offer.subscribed ? t("Manage") : t("Subscribe")}</OfferLink>
    </OfferCard>
  );
}
