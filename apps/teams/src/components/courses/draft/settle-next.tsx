"use client";

import { SettleCard } from "@/components/look/settle-card";
import { useChange } from "@/components/use-change";
import { checkCourseAction, writeAgainAction } from "@/lib/actions/training-actions";
import { useEstimatedPrice } from "@zoonk/company-prices/estimated-price";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useCourseRefusals } from "../use-refusals";
import { type WritingCost, useWritingPrice } from "../writing-price";
import { AllPoints } from "./all-points";
import { type ToSettle } from "./list-to-settle";
import { SettlePoint } from "./settle-point";
import { SettleQuestion } from "./settle-question";
import { SettleStillRight } from "./settle-still-right";
import { SettleUpdate } from "./settle-update";

type OfCourse = { company: string; cost: WritingCost; trainingId: string };

function NotWritten({ company, cost, lessons, trainingId }: OfCourse & { lessons?: number }) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const { change, pending } = useChange();

  return (
    <SettleCard
      amount={toPrice(lessons)}
      title={t({
        description: "Over the button that writes again the lessons our AI couldn't write.",
        message:
          "{count, plural, one {# lesson couldn’t be written.} other {# lessons couldn’t be written.}}",
        values: { count: lessons ?? 1 },
      })}
    >
      <EnterButton
        busy={pending}
        onClick={() => change(() => writeAgainAction(company, { trainingId }), { refusals })}
        size="lg"
      >
        {t({ description: "Writes again what couldn't be written.", message: "Try again" })}
      </EnterButton>
    </SettleCard>
  );
}

function NotChecked({ company, cost: { checkCents, currency }, trainingId }: OfCourse) {
  const t = useExtracted();
  const toEstimate = useEstimatedPrice(useAppLocale(), currency);
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();

  return (
    <SettleCard
      amount={checkCents === null ? undefined : toEstimate(checkCents)}
      title={t({
        description:
          "Nobody compared a course with the documents and rules a company gave for it, since they or its lessons changed.",
        message: "Nobody checked it against your documents yet.",
      })}
    >
      <EnterButton
        busy={pending}
        onClick={() => change(() => checkCourseAction(company, { trainingId }), { refusals })}
        size="lg"
      >
        {t({
          description:
            "A button. Compares a course with the documents and rules a company gave for it, since nobody could before.",
          message: "Check it",
        })}
      </EnterButton>
    </SettleCard>
  );
}

/** One at a time. The next takes its place once it's settled, and focus goes with it. */
export function SettleNext({
  items,
  toWrite,
  ...ofCourse
}: OfCourse & {
  items: readonly ToSettle[];
  /** How many lessons are written again to add everything its documents say. Null when none can be yet. */
  toWrite: number | null;
}) {
  const t = useExtracted();
  const card = useRef<HTMLDivElement>(null);
  const [isListing, setIsListing] = useState(false);
  const [first] = items;
  const id = first?.id;
  const shown = useRef(id);
  const points = items.flatMap((item) => (item.kind === "point" ? item.point : []));

  useEffect(() => {
    if (shown.current !== id) {
      shown.current = id;
      card.current?.focus({ preventScroll: true });
    }
  }, [id]);

  if (!first) {
    return null;
  }

  return (
    <div className="flex flex-col items-start gap-2 outline-none *:w-full" ref={card} tabIndex={-1}>
      {first.kind === "failed" && <NotWritten lessons={first.lessons} {...ofCourse} />}
      {first.kind === "unchecked" && <NotChecked {...ofCourse} />}
      {first.kind === "stillRight" && <SettleStillRight {...ofCourse} />}
      {first.kind === "update" && <SettleUpdate changes={first.changes} {...ofCourse} />}
      {first.kind === "question" && (
        <SettleQuestion key={`question:${first.id}`} question={first.question} {...ofCourse} />
      )}
      {first.kind === "point" && (
        <SettlePoint key={`point:${first.id}`} point={first.point} {...ofCourse} />
      )}
      {first.kind === "point" && points.length > 1 && (
        <Button
          className="w-fit!"
          edge="start"
          onClick={() => setIsListing(true)}
          size="sm"
          variant="ghost"
        >
          {t({
            description:
              "A button. Opens the list of everything a company's documents say that a course doesn't.",
            message: "See all {count, number}",
            values: { count: points.length },
          })}
        </Button>
      )}
      {isListing && points.length > 0 && (
        <AllPoints
          onClose={() => setIsListing(false)}
          points={points}
          toWrite={toWrite}
          {...ofCourse}
        />
      )}
    </div>
  );
}
