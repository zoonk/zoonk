"use client";

import { useCourseRefusals } from "@/components/courses/use-refusals";
import { type WritingCost, useWritingPrice } from "@/components/courses/writing-price";
import { Give } from "@/components/give/give";
import { type NamedThing } from "@/components/give/giving";
import { useChange } from "@/components/use-change";
import { takeLibraryAction } from "@/lib/actions/training-actions";
import { getDraftPath } from "@/lib/training-paths";
import { type seeLibraryChapter } from "@zoonk/core/teams/library/see-library-chapter";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { CheckIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";

type Seen = z.output<typeof seeLibraryChapter.output>;
type Chapter = Seen["chapter"];

function Lessons({ lessons }: Pick<Chapter, "lessons">) {
  const t = useExtracted();

  return (
    <ListGroup as="ol">
      {lessons.map(({ id, minutes, title }, index) => (
        <li key={id}>
          <ListRow className="items-center">
            <span className="text-muted-foreground w-5 shrink-0 text-sm tabular-nums">
              {index + 1}
            </span>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>{t("{minutes} min", { minutes: String(minutes) })}</ListRowTrailing>
          </ListRow>
        </li>
      ))}
    </ListGroup>
  );
}

/** One chapter, or two that follow each other, and the press that gives them with what it costs. */
export function ChapterChoice({
  company,
  cost,
  mayGive,
  seen: { chapter, course, next, today },
}: {
  company: string;
  cost: WritingCost;
  /** Whoever only writes adds it to the company's courses, and somebody else gives it. */
  mayGive: boolean;
  seen: Seen;
}) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const { change, pending } = useChange();
  const [hasNext, setHasNext] = useState(false);

  const picked = next && hasNext ? [chapter, next] : [chapter];

  const toWrite = picked
    .flatMap(({ lessons }) => lessons)
    .filter(({ isWritten }) => !isWritten).length;

  const isBlocked = toWrite > 0 && cost.kind !== "company";
  const title = chapter.title;

  const take = (onReady: (thing: NamedThing) => void) =>
    change(
      () =>
        takeLibraryAction(company, {
          chapterIds: picked.map(({ id }) => id),
          courseId: course.id,
          title,
        }),
      {
        onReady: ({ trainingId }) => onReady({ thing: { kind: "training", trainingId }, title }),
        refusals,
      },
    );

  return (
    <>
      <Lessons lessons={chapter.lessons} />
      {next && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "Title over the chapter that follows this one in the same course.",
              message: "The next chapter",
            })}
          </PageSectionTitle>
          <ListGroup>
            <ListRowButton
              aria-pressed={hasNext}
              chevron={false}
              onClick={() => setHasNext(!hasNext)}
            >
              <ListRowIcon>{hasNext ? <CheckIcon /> : <PlusIcon />}</ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{next.title}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>
                {t("{count, plural, one {# lesson} other {# lessons}}", {
                  count: next.lessons.length,
                })}
              </ListRowTrailing>
            </ListRowButton>
          </ListGroup>
          {hasNext && <Lessons lessons={next.lessons} />}
        </PageSection>
      )}
      <BottomBar
        note={(isBlocked && refusals.noPlan) || (toWrite > 0 && toPrice(toWrite)) || undefined}
      >
        <BottomBarActions>
          {mayGive ? (
            <Give
              busy={pending}
              company={company}
              disabled={isBlocked}
              from={{ take }}
              today={today}
              variant="default"
            />
          ) : (
            <EnterButton
              busy={pending}
              disabled={isBlocked}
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
    </>
  );
}
