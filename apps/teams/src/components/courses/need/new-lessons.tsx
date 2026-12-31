"use client";

import { PlanButton } from "@/components/billing/plan-button";
import { useChange } from "@/components/use-change";
import { writeAgainAction, writeCourseAction } from "@/lib/actions/training-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { getGround } from "@zoonk/learn/_components/ground";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { Button } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { Undo2Icon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type SeenTraining } from "../seen-training";
import { useCourseRefusals } from "../use-refusals";
import { type WritingCost, useWritingPrice } from "../writing-price";

type Lesson = SeenTraining["editions"][number]["lessons"][number];

const PICTURE_SIZE = 40;
const PLACES = [0, 1, 2];

function Panel({ children, foot }: { children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-xl p-5" style={getGround("neutral").style}>
      {children}
      {foot && <div className="flex flex-wrap items-center justify-between gap-3">{foot}</div>}
    </div>
  );
}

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
    <li className="flex items-center gap-3">
      <LessonPicture
        className={cn("text-muted-foreground size-10 shrink-0", isOut && "opacity-40")}
        drawn
        picture={picture}
        size={PICTURE_SIZE}
      />
      <span
        className={cn(
          "long-words min-w-0 flex-1 text-base font-medium wrap-anywhere",
          isOut && "text-muted-foreground line-through",
        )}
      >
        {title}
      </span>
      {(isOut || mayTakeOut) && (
        <Button
          aria-label={label}
          edge="end"
          icon={<Icon aria-hidden="true" />}
          onClick={onChange}
          size="icon-sm"
          variant="ghost"
        />
      )}
    </li>
  );
}

function BeingNamed({ hasDocuments }: { hasDocuments: boolean }) {
  const t = useExtracted();

  return (
    <Panel>
      <p className="sr-only" role="status">
        {hasDocuments ? t("Reading your files…") : t("Planning the lessons…")}
      </p>
      {PLACES.map((place) => (
        <div aria-hidden="true" className="flex items-center gap-3" key={place}>
          <Skeleton className="size-10 shrink-0 rounded-lg" />
          <Skeleton className="h-4 w-48 max-w-full rounded-sm" />
        </div>
      ))}
      <RefreshUntilReady again={t("Check again")} />
    </Panel>
  );
}

function CouldNotName({ company, trainingId }: { company: string; trainingId: string }) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();

  return (
    <Panel
      foot={
        <EnterButton
          busy={pending}
          className="ms-auto"
          onClick={() => change(() => writeAgainAction(company, { trainingId }), { refusals })}
          size="lg"
        >
          {t({ description: "Writes again what couldn't be written.", message: "Try again" })}
        </EnterButton>
      }
    >
      <p className="font-medium">
        {t({
          description:
            "In place of a new course's lessons: our AI couldn't say what they would be.",
          message: "We couldn’t plan this one.",
        })}
      </p>
    </Panel>
  );
}

/** A new course's lessons by name, and the one press that has them written, with about how much beside it. */
export function NewLessons({
  company,
  cost,
  training: { documents, editions, id: trainingId, stage },
}: {
  company: string;
  cost: WritingCost;
  training: SeenTraining;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const { change, pending } = useChange();
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());
  const lessons = editions[0]?.lessons ?? [];
  const kept = lessons.filter(({ id }) => !out.has(id));

  if (stage === "notNamed") {
    return <CouldNotName company={company} trainingId={trainingId} />;
  }

  if (stage === "naming" || lessons.length === 0) {
    return <BeingNamed hasDocuments={documents.length > 0} />;
  }

  const toggle = (id: string) =>
    setOut((current) =>
      current.has(id)
        ? new Set([...current].filter((one) => one !== id))
        : new Set([...current, id]),
    );

  const label = t({
    description:
      "A button. Has the lessons listed over it written, which costs what's said beside it.",
    message: "Write {count, plural, one {# lesson} other {# lessons}}",
    values: { count: kept.length },
  });

  return (
    <Panel
      foot={
        <>
          <span className="text-muted-foreground text-sm">
            {cost.kind === "noPlan" ? refusals.noPlan : toPrice(kept.length)}
          </span>
          {cost.kind === "noPlan" ? (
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
              size="lg"
            >
              {label}
            </EnterButton>
          )}
        </>
      }
    >
      <ol className="flex flex-col gap-3">
        {lessons.map((lesson) => (
          <NewLesson
            isOut={out.has(lesson.id)}
            key={lesson.id}
            lesson={lesson}
            mayTakeOut={kept.length > 1}
            onChange={() => toggle(lesson.id)}
          />
        ))}
      </ol>
      {lessons.some(({ picture }) => picture === null) && (
        <RefreshUntilReady again={t("Check again")} />
      )}
    </Panel>
  );
}
