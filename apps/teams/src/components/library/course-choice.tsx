"use client";

import { PlanBar } from "@/components/billing/plan-button";
import { CourseChapters } from "@/components/courses/course-chapters";
import { useCourseRefusals } from "@/components/courses/use-refusals";
import { type WritingCost, useWritingPrice } from "@/components/courses/writing-price";
import { Give } from "@/components/give/give";
import { type NamedThing } from "@/components/give/giving";
import { useChange } from "@/components/use-change";
import { takeLibraryAction } from "@/lib/actions/training-actions";
import { getDraftPath } from "@/lib/training-paths";
import { type seeLibraryCourse } from "@zoonk/core/teams/library/see-library-course";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowNumber,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";

type Seen = z.output<typeof seeLibraryCourse.output>;
type Chapter = Seen["chapters"][number];

function countMinutes(chapters: readonly Chapter[]): number {
  return chapters.flatMap(({ lessons }) => lessons).reduce((sum, { minutes }) => sum + minutes, 0);
}

function Lessons({ lessons }: Pick<Chapter, "lessons">) {
  const toLength = useFormatDuration();

  return (
    <ListGroup as="ol">
      {lessons.map(({ id, minutes, title }, index) => (
        <li key={id}>
          <ListRow className="items-center">
            <ListRowNumber>{index + 1}</ListRowNumber>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>{toLength(minutes)}</ListRowTrailing>
          </ListRow>
        </li>
      ))}
    </ListGroup>
  );
}

function useLessonCount() {
  const t = useExtracted();

  return (count: number) => t("{count, plural, one {# lesson} other {# lessons}}", { count });
}

function WholeCourse({ chapters }: Pick<Seen, "chapters">) {
  const t = useExtracted();
  const toCount = useLessonCount();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "[course-chapters] The chapters of a course.", message: "Chapters" })}
      </PageSectionTitle>
      <CourseChapters
        chapters={chapters.map(({ id, lessons, title }, index) => ({
          children: <Lessons lessons={lessons} />,
          id,
          mark: <ListRowNumber>{index + 1}</ListRowNumber>,
          title,
          value: toCount(lessons.length),
        }))}
      />
    </PageSection>
  );
}

function OneChapter({
  chapters,
  onPick,
  picked,
}: Pick<Seen, "chapters"> & { onPick: (chapter: Chapter) => void; picked: Chapter }) {
  const t = useExtracted();
  const toCount = useLessonCount();

  return (
    <>
      <PageSection>
        <PageSectionTitle>{picked.title}</PageSectionTitle>
        <Lessons lessons={picked.lessons} />
      </PageSection>
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Title over the other chapters of a course, to pick one of them.",
            message: "Another chapter",
          })}
        </PageSectionTitle>
        <ListGroup>
          {chapters
            .filter(({ id }) => id !== picked.id)
            .map((chapter) => (
              <ListRowButton
                chevron={false}
                key={chapter.id}
                onClick={() => {
                  onPick(chapter);
                  globalThis.scrollTo({ top: 0 });
                }}
              >
                <ListRowNumber>{chapters.indexOf(chapter) + 1}</ListRowNumber>
                <ListRowContent>
                  <ListRowTitle>{chapter.title}</ListRowTitle>
                </ListRowContent>
                <ListRowTrailing>{toCount(chapter.lessons.length)}</ListRowTrailing>
              </ListRowButton>
            ))}
        </ListGroup>
      </PageSection>
    </>
  );
}

function WaitsForPlan({ mayGive }: { mayGive: boolean }) {
  const t = useExtracted();
  const refusals = useCourseRefusals();

  return mayGive ? (
    <PlanBar
      note={t({
        description: "Over the button that gives a course, whose press shows what a plan costs.",
        message: "Your company needs a plan to give this to somebody.",
      })}
    >
      {t({
        description: "A button. Opens who gets a course, a conversation to practice or a language.",
        message: "Give it to…",
      })}
    </PlanBar>
  ) : (
    <PlanBar note={refusals.noPlan}>
      {t({
        description: "Adds one of Zoonk's courses to a company's own list.",
        message: "Take it",
      })}
    </PlanBar>
  );
}

export function CourseChoice({
  chapterId,
  company,
  cost,
  isChapter,
  mayGive,
  seen: { chapters, course, today },
}: {
  /** The one somebody found. */
  chapterId: string;
  company: string;
  cost: WritingCost;
  /** They looked for that chapter, and not for the course it's in. */
  isChapter: boolean;
  /** Whoever only writes adds it to the company's courses, and somebody else gives it. */
  mayGive: boolean;
  seen: Seen;
}) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const toLength = useFormatDuration();
  const { change, pending } = useChange();
  const [part, setPart] = useState<"chapter" | "course">(isChapter ? "chapter" : "course");
  const [pickedId, setPickedId] = useState(chapterId);

  const chapter = chapters.find(({ id }) => id === pickedId) ?? chapters[0];

  if (!chapter) {
    return null;
  }

  const isWhole = part === "course" || chapters.length === 1;
  const given = isWhole ? chapters : [chapter];
  const { title } = isWhole ? course : chapter;
  const minutes = countMinutes(given);

  const toWrite = given
    .flatMap(({ lessons }) => lessons)
    .filter(({ isWritten }) => !isWritten).length;

  const isBlocked = toWrite > 0 && cost.kind !== "company";

  const take = (onReady: (thing: NamedThing) => void) =>
    change(
      () =>
        takeLibraryAction(company, {
          chapterIds: isWhole ? undefined : [chapter.id],
          courseId: course.id,
          title,
        }),
      {
        onReady: ({ trainingId }) =>
          onReady({ minutes, thing: { kind: "training", trainingId }, title }),
        refusals,
      },
    );

  return (
    <>
      {chapters.length > 1 && (
        <ChoiceRows
          choices={[
            {
              description: t("{count, plural, one {# chapter} other {# chapters}}", {
                count: chapters.length,
              }),
              label: t({
                description: "A choice: give people every chapter of a course.",
                message: "The whole course",
              }),
              trailing: toLength(countMinutes(chapters)),
              value: "course",
            },
            {
              description: chapter.title,
              label: t({
                description: "A choice: give people one chapter of a course, and not all of it.",
                message: "One chapter",
              }),
              trailing: toLength(countMinutes([chapter])),
              value: "chapter",
            },
          ]}
          label={t({
            description:
              "What screen readers call the choice between a whole course and a chapter.",
            message: "How much of it to give",
          })}
          onChange={setPart}
          stackOnPhone={false}
          value={part}
        />
      )}
      {isWhole && chapters.length > 1 && <WholeCourse chapters={chapters} />}
      {isWhole && chapters.length === 1 && <Lessons lessons={chapter.lessons} />}
      {!isWhole && (
        <OneChapter chapters={chapters} onPick={({ id }) => setPickedId(id)} picked={chapter} />
      )}
      {isBlocked ? (
        <WaitsForPlan mayGive={mayGive} />
      ) : (
        <BottomBar note={toWrite > 0 && toPrice(toWrite, { asTheyGo: given.length > 1 })}>
          <BottomBarActions>
            {mayGive ? (
              <Give busy={pending} company={company} from={{ take }} isMain today={today} />
            ) : (
              <EnterButton
                busy={pending}
                onClick={() =>
                  take(({ thing }) => {
                    if (thing.kind === "training") {
                      router.push(getDraftPath({ company, trainingId: thing.trainingId }));
                    }
                  })
                }
              >
                {t({
                  description: "Adds one of Zoonk's courses to a company's own list.",
                  message: "Take it",
                })}
              </EnterButton>
            )}
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}
