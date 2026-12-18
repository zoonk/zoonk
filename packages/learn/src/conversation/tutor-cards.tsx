"use client";

import { type TutorToolOffer } from "@zoonk/core/lesson-questions/tutor-tool-offer-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { type ComponentProps, createContext } from "react";
import { type DecideTutorPlanChange, type TutorPlanChange } from "./tutor-plan-change";
import { type TutorToolActions, type TutorToolOfferCard } from "./tutor-tool-offer";

export const TutorActionVariant = createContext<"default" | "outline" | null>(null);

const planChangeCard = createOnDemand(() => import("./tutor-plan-change"));
const toolOfferCard = createOnDemand(() => import("./tutor-tool-offer"));

export function preloadTutorCards() {
  void planChangeCard.load();
  void toolOfferCard.load();
}

function PlanChangeCard(props: ComponentProps<typeof TutorPlanChange>) {
  const card = planChangeCard.useModule();

  if (!card) {
    return null;
  }

  const Card = card.TutorPlanChange;

  return <Card {...props} />;
}

function ToolOfferCard(props: ComponentProps<typeof TutorToolOfferCard>) {
  const card = toolOfferCard.useModule();

  if (!card) {
    return null;
  }

  const Card = card.TutorToolOfferCard;

  return <Card {...props} />;
}

export type TutorCards = {
  renderPlanChange: (input: {
    change: PlanChangeView;
    /** Drawn inside the change card that applies it, which owns the decision: no surface, no buttons. */
    embedded?: boolean;
    onAnswered: (change: PlanChangeView) => void;
  }) => React.ReactNode;
  renderToolOffer: (offer: TutorToolOffer) => React.ReactNode;
};

export type TutorCardActions = { decide: DecideTutorPlanChange; tools: TutorToolActions };

export function getTutorCards({
  decide,
  tools,
  lessonId,
}: TutorCardActions & { lessonId?: string }): TutorCards {
  return {
    renderPlanChange: ({ change, embedded, onAnswered }) => (
      <PlanChangeCard
        change={change}
        decide={decide}
        embedded={embedded}
        lessonId={lessonId}
        onAnswered={onAnswered}
      />
    ),
    renderToolOffer: (offer) => <ToolOfferCard actions={tools} offer={offer} />,
  };
}
