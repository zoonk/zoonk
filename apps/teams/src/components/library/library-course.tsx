"use client";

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

type InCompany = {
  company: string;
  cost: WritingCost;
  /** Whoever only writes adds it to the company's courses, and somebody else gives it. */
  mayGive: boolean;
  seen: Seen;
};

/** Null when they're all written. */
function useToWrite(chapters: readonly Chapter[], cost: WritingCost): string | null {
  const toPrice = useWritingPrice(cost);

  const count = chapters
    .flatMap(({ lessons }) => lessons)
    .filter(({ isWritten }) => !isWritten).length;

  return count > 0 ? toPrice(count, { asTheyGo: chapters.length > 1 }) : null;
}

/** Gives the whole course, or one chapter of it. It's the company's own from then on. */
function TakeIt({
  chapter,
  company,
  cost,
  mayGive,
  seen: { chapters, course, today },
}: InCompany & { chapter?: Chapter }) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();
  const given = chapter ? [chapter] : chapters;
  const price = useToWrite(given, cost);
  const title = chapter?.title ?? course.title;

  const minutes = given
    .flatMap(({ lessons }) => lessons)
    .reduce((sum, lesson) => sum + lesson.minutes, 0);

  const take = (onReady: (thing: NamedThing) => void) =>
    change(
      () =>
        takeLibraryAction(company, {
          chapterIds: chapter && [chapter.id],
          courseId: course.id,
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

function ChapterSheet({
  chapter,
  onClose,
  ...shown
}: InCompany & { chapter: Chapter; onClose: () => void }) {
  const price = useToWrite([chapter], shown.cost);

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{chapter.title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <ListGroup>
            {chapter.lessons.map(({ id, picture, title }) => (
              <PictureRow key={id} picture={picture} title={title} />
            ))}
          </ListGroup>
        </DrawerContent>
        <DrawerFooter note={price && <p className="text-muted-foreground text-sm">{price}</p>}>
          <TakeIt chapter={chapter} {...shown} />
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}

/** One of Zoonk's: its lessons, or its chapters when it has some, each of which can be given alone. */
export function LibraryCourse({ opensOn, ...shown }: InCompany & { opensOn: string | null }) {
  const t = useExtracted();
  const { cost, seen } = shown;
  const { chapters } = seen;
  const [openId, setOpenId] = useState(opensOn);
  const price = useToWrite(chapters, cost);
  const open = chapters.find(({ id }) => id === openId);
  const [first] = chapters;

  return (
    <>
      {chapters.length > 1 ? (
        <div>
          <PictureCards most={LESSONS_ACROSS}>
            {chapters.map((chapter) => (
              <PictureCard
                key={chapter.id}
                open={{ onClick: () => setOpenId(chapter.id) }}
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
      {open && chapters.length > 1 && (
        <ChapterSheet chapter={open} onClose={() => setOpenId(null)} {...shown} />
      )}
      <BottomBar note={price}>
        <BottomBarActions>
          <TakeIt {...shown} />
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
