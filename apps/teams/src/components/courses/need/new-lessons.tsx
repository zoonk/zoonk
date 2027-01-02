"use client";

import { PlanButton } from "@/components/billing/plan-button";
import { PricedAction } from "@/components/look/priced-action";
import { useChange } from "@/components/use-change";
import { writeAgainAction, writeCourseAction } from "@/lib/actions/training-actions";
import { type Fit } from "@zoonk/core/teams/library/fit";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  PictureCard,
  PictureCardSkeleton,
  PictureCards,
} from "@zoonk/learn/_components/picture-card";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Undo2Icon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { LESSONS_ACROSS } from "../draft/lesson-cards";
import { type SeenTraining } from "../seen-training";
import { useCourseRefusals } from "../use-refusals";
import { type WritingCost, useWritingPrice } from "../writing-price";
import { WhatFits } from "./what-fits";

type Lesson = SeenTraining["editions"][number]["lessons"][number];

type OfCourse = { company: string; cost: WritingCost; trainingId: string };

const PLACES = [0, 1, 2];

function NewLesson({
  isOut,
  lesson: { picture, title },
  mayTakeOut,
  onChange,
}: {
  isOut: boolean;
  lesson: Lesson;
  /** The last one stays, since a course has something in it. */
  mayTakeOut: boolean;
  onChange: () => void;
}) {
  const t = useExtracted();
  const Icon = isOut ? Undo2Icon : XIcon;

  const label = isOut
    ? t({
        description: "A button. Puts back a lesson somebody just took out of a new course.",
        message: "Put {title} back",
        values: { title },
      })
    : t({
        description: "A button. Takes a lesson out of a new course before it's written.",
        message: "Take out {title}",
        values: { title },
      });

  return (
    <PictureCard
      mark={
        (isOut || mayTakeOut) && (
          <Button
            aria-label={label}
            className="-m-2"
            icon={<Icon aria-hidden="true" />}
            onClick={onChange}
            size="icon-sm"
            variant="ghost"
          />
        )
      }
      picture={picture}
      state="waiting"
      title={isOut ? <s className="text-muted-foreground font-normal">{title}</s> : title}
    />
  );
}

/** The one press that spends, with about how much beside it. */
function WriteBar({ company, cost, kept, trainingId }: OfCourse & { kept: readonly Lesson[] }) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const { change, pending } = useChange();
  const isBlocked = cost.kind === "noPlan";

  const label = t({
    description:
      "A button. Has the lessons listed over it written, which costs what's said beside it.",
    message: "Write {count, plural, one {# lesson} other {# lessons}}",
    values: { count: kept.length },
  });

  return (
    <BottomBar>
      <BottomBarActions>
        <PricedAction price={isBlocked ? refusals.noPlan : toPrice(kept.length)}>
          {isBlocked ? (
            <PlanButton>{label}</PlanButton>
          ) : (
            <EnterButton
              busy={pending}
              onClick={() =>
                change(
                  () =>
                    writeCourseAction(company, { lessonIds: kept.map(({ id }) => id), trainingId }),
                  { refusals },
                )
              }
            >
              {label}
            </EnterButton>
          )}
        </PricedAction>
      </BottomBarActions>
    </BottomBar>
  );
}

function TryAgainBar({ company, trainingId }: Omit<OfCourse, "cost">) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton
          busy={pending}
          onClick={() => change(() => writeAgainAction(company, { trainingId }), { refusals })}
        >
          {t({ description: "Writes again what couldn't be written.", message: "Try again" })}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}

function BeingNamed({ hasDocuments }: { hasDocuments: boolean }) {
  const t = useExtracted();

  return (
    <>
      <p className="sr-only" role="status">
        {hasDocuments ? t("Reading your files…") : t("Planning the lessons…")}
      </p>
      <PictureCards aria-hidden="true" most={LESSONS_ACROSS}>
        {PLACES.map((place) => (
          <PictureCardSkeleton key={place} />
        ))}
      </PictureCards>
      <RefreshUntilReady again={t("Check again")} />
    </>
  );
}

/**
 * A new course by the names of its lessons, gray until they're written, beside what's there already for the same need.
 * It's the draft's own page before it comes to life.
 */
export function NewLessons({
  company,
  cost,
  fits,
  training: { documents, editions, id: trainingId, stage },
}: {
  company: string;
  cost: WritingCost;
  fits: readonly Fit[];
  training: SeenTraining;
}) {
  const t = useExtracted();
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());
  const lessons = editions[0]?.lessons ?? [];
  const kept = lessons.filter(({ id }) => !out.has(id));
  const hasFailed = stage === "notNamed";
  const isNamed = stage === "named" && lessons.length > 0;

  const toggle = (id: string) =>
    setOut(new Set(out.has(id) ? [...out].filter((one) => one !== id) : [...out, id]));

  return (
    <>
      <WhatFits company={company} fits={fits} trainingId={trainingId}>
        {hasFailed && (
          <p className="font-medium">
            {t({
              description:
                "In place of a new course's lessons: our AI couldn't say what they would be.",
              message: "We couldn’t plan this one.",
            })}
          </p>
        )}
        {!hasFailed && !isNamed && <BeingNamed hasDocuments={documents.length > 0} />}
        {isNamed && (
          <PictureCards most={LESSONS_ACROSS}>
            {lessons.map((lesson) => (
              <NewLesson
                isOut={out.has(lesson.id)}
                key={lesson.id}
                lesson={lesson}
                mayTakeOut={kept.length > 1}
                onChange={() => toggle(lesson.id)}
              />
            ))}
          </PictureCards>
        )}
        {isNamed && lessons.some(({ picture }) => picture === null) && (
          <RefreshUntilReady again={t("Check again")} />
        )}
      </WhatFits>
      {hasFailed && <TryAgainBar company={company} trainingId={trainingId} />}
      {isNamed && <WriteBar company={company} cost={cost} kept={kept} trainingId={trainingId} />}
    </>
  );
}
