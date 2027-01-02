"use client";

import { useCompany } from "@/components/app/company-context";
import { PlanButton } from "@/components/billing/plan-button";
import { LESSONS_ACROSS } from "@/components/courses/draft/lesson-cards";
import { LessonsSection } from "@/components/courses/lessons-section";
import { useCourseRefusals } from "@/components/courses/use-refusals";
import { type WritingCost, useWritingPrice } from "@/components/courses/writing-price";
import { useGive } from "@/components/give/give";
import { type NamedThing } from "@/components/give/giving";
import { useChange } from "@/components/use-change";
import { takeLibraryAction } from "@/lib/actions/training-actions";
import { getCoursePath } from "@/lib/training-paths";
import { type seeLibraryCourse } from "@zoonk/core/teams/library/see-library-course";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { findPicture } from "./find-picture";

type Seen = z.output<typeof seeLibraryCourse.output>;
type Chapter = Seen["chapters"][number];

/** What somebody came to take, by the name they saw it under. */
export type PickedChapters = { chapterIds: readonly string[]; title: string };

type Part = { chapters: readonly Chapter[]; title: string };

type InCompany = {
  company: string;
  cost: WritingCost;
  /** The draft they came from. */
  insteadOf?: string;
  /** Whoever only writes adds it to the company's courses, and somebody else gives it. */
  mayGive: boolean;
  seen: Seen;
};

/** Null when none of them is there anymore. */
function findPart(
  chapters: readonly Chapter[],
  { chapterIds, title }: PickedChapters,
): Part | null {
  const picked = chapterIds.flatMap((id) => chapters.find((chapter) => chapter.id === id) ?? []);
  return picked.length > 0 ? { chapters: picked, title } : null;
}

/** Null when they're all written. */
function useToWrite(chapters: readonly Chapter[], cost: WritingCost): string | null {
  // Nothing of ours is ever somebody's one free course.
  const toPrice = useWritingPrice({ ...cost, kind: "company" });

  const count = chapters
    .flatMap(({ lessons }) => lessons)
    .filter(({ isWritten }) => !isWritten).length;

  return count > 0 ? toPrice(count, { asTheyGo: chapters.length > 1 }) : null;
}

/** Whoever belongs to more than one company sees which of them pays, since a phone's page doesn't name it. */
function PayingCompany() {
  const mine = useCompany();

  return (
    mine &&
    mine.companies.length > 1 && (
      <span className="text-foreground me-2 font-medium">{mine.current.name}</span>
    )
  );
}

/** Gives the whole course, or a part of it. It's the company's own from then on. */
function TakeIt({
  company,
  cost,
  insteadOf,
  mayGive,
  part,
  seen: { chapters, course, today },
}: InCompany & { part?: Part }) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();
  const given = part?.chapters ?? chapters;
  const price = useToWrite(given, cost);
  const title = part?.title ?? course.title;

  const minutes = given
    .flatMap(({ lessons }) => lessons)
    .reduce((sum, lesson) => sum + lesson.minutes, 0);

  const take = (onReady: (thing: NamedThing) => void) =>
    change(
      () =>
        takeLibraryAction(company, {
          chapterIds: part?.chapters.map(({ id }) => id),
          courseId: course.id,
          insteadOf,
          title,
        }),
      {
        onReady: ({ trainingId }) =>
          onReady({ minutes, thing: { kind: "training", trainingId }, title }),
        refusals,
      },
    );

  const { press } = useGive({ company, from: { take }, today });

  const add = () =>
    take(({ thing }) => {
      if (thing.kind === "training") {
        router.push(getCoursePath({ company, trainingId: thing.trainingId }));
      }
    });

  const label = mayGive
    ? t({
        description: "A button. Opens who gets a course, a conversation to practice or a language.",
        message: "Give it to…",
      })
    : t({
        description: "Adds one of Zoonk's courses to a company's own list.",
        message: "Take it",
      });

  if (price !== null && cost.kind !== "company") {
    return <PlanButton>{label}</PlanButton>;
  }

  return (
    <EnterButton busy={pending} onClick={mayGive ? press : add}>
      {label}
    </EnterButton>
  );
}

function PartSheet({ onClose, part, ...shown }: InCompany & { onClose: () => void; part: Part }) {
  const price = useToWrite(part.chapters, shown.cost);

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{part.title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <ListGroup>
            {part.chapters
              .flatMap(({ lessons }) => lessons)
              .map(({ id, picture, title }) => (
                <PictureRow key={id} picture={picture} title={title} />
              ))}
          </ListGroup>
        </DrawerContent>
        <DrawerFooter
          note={
            price && (
              <p className="text-muted-foreground text-sm">
                <PayingCompany />
                {price}
              </p>
            )
          }
        >
          <TakeIt part={part} {...shown} />
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}

/** One of Zoonk's: its lessons, or its chapters when it has some, each of which can be given alone. */
export function LibraryCourse({
  opensOn,
  ...shown
}: InCompany & { opensOn: PickedChapters | null }) {
  const t = useExtracted();
  const { cost, seen } = shown;
  const { chapters } = seen;
  const [picked, setPicked] = useState(opensOn);
  const price = useToWrite(chapters, cost);
  const part = picked && findPart(chapters, picked);
  const [first] = chapters;

  return (
    <>
      {chapters.length > 1 ? (
        <div>
          <PictureCards most={LESSONS_ACROSS}>
            {chapters.map((chapter) => (
              <PictureCard
                key={chapter.id}
                open={{
                  onClick: () => setPicked({ chapterIds: [chapter.id], title: chapter.title }),
                }}
                picture={findPicture(chapter)}
                title={chapter.title}
              >
                {t("{count, plural, one {# lesson} other {# lessons}}", {
                  count: chapter.lessons.length,
                })}
              </PictureCard>
            ))}
          </PictureCards>
        </div>
      ) : (
        <LessonsSection>
          <PictureCards most={LESSONS_ACROSS}>
            {first?.lessons.map(({ id, picture, title }) => (
              <PictureCard key={id} picture={picture} title={title} />
            ))}
          </PictureCards>
        </LessonsSection>
      )}
      {part && chapters.length > 1 && (
        <PartSheet onClose={() => setPicked(null)} part={part} {...shown} />
      )}
      <BottomBar
        note={
          price && (
            <>
              <PayingCompany />
              {price}
            </>
          )
        }
      >
        <BottomBarActions>
          <TakeIt {...shown} />
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
