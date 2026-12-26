"use client";

import { PlanBar } from "@/components/billing/plan-button";
import { useChange } from "@/components/use-change";
import { takeLibraryAction } from "@/lib/actions/training-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { getLawCoursePath } from "@/lib/required-paths";
import { getDraftPath } from "@/lib/training-paths";
import { type Sorted } from "@zoonk/core/teams/trainings/sort-need";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost, useWritingPrice } from "./writing-price";

export function WayAction({
  busy,
  company,
  cost,
  onWrite,
  sorted,
  way,
  words,
}: {
  busy: boolean;
  company: string;
  cost: WritingCost;
  onWrite: (sorted: Pick<Sorted, "title">, words: string) => void;
  sorted: Sorted;
  way: Sorted["way"];
  words: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const { change, pending } = useChange();
  const [first] = sorted.chapters;

  const links: Partial<Record<Sorted["way"], { label: string; path: string }>> = {
    conversation: { label: t("Make the conversation"), path: "/practice/make" },
    language: {
      label: t({
        description: "Opens the company's people, to give some of them a language to learn.",
        message: "Choose who learns it",
      }),
      path: "/people",
    },
  };

  const isBlocked = cost.kind === "noPlan";

  const link = links[way];

  if (link) {
    return (
      <BottomBar>
        <BottomBarActions>
          <EnterLink href={getCompanyPath(company, link.path)}>{link.label}</EnterLink>
        </BottomBarActions>
      </BottomBar>
    );
  }

  if (way === "law" && sorted.law) {
    return (
      <BottomBar>
        <BottomBarActions>
          <EnterLink href={getLawCoursePath(company, sorted.law)}>
            {t({ description: "Opens a course Zoonk already has.", message: "See the course" })}
          </EnterLink>
        </BottomBarActions>
      </BottomBar>
    );
  }

  if (way === "talk") {
    return null;
  }

  if (way === "library" && first) {
    const toWrite = sorted.chapters
      .flatMap(({ lessons }) => lessons)
      .filter(({ isWritten }) => !isWritten).length;

    const label = t({
      description: "Adds one of Zoonk's courses to a company's own list.",
      message: "Take it",
    });

    if (toWrite > 0 && isBlocked) {
      return <PlanBar note={refusals.noPlan}>{label}</PlanBar>;
    }

    return (
      <BottomBar note={toWrite > 0 && toPrice(toWrite, { asTheyGo: sorted.chapters.length > 1 })}>
        <BottomBarActions>
          <EnterButton
            busy={pending}
            onClick={() =>
              change(
                () =>
                  takeLibraryAction(company, {
                    chapterIds: sorted.chapters.map(({ id }) => id),
                    courseId: first.course.id,
                    title: sorted.title,
                  }),
                {
                  onReady: ({ trainingId }) => router.push(getDraftPath({ company, trainingId })),
                  refusals,
                },
              )
            }
          >
            {label}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    );
  }

  const label = t({ description: "Starts writing a new course.", message: "Write it" });

  if (isBlocked) {
    return <PlanBar note={refusals.noPlan}>{label}</PlanBar>;
  }

  return (
    <BottomBar note={toPrice()}>
      <BottomBarActions>
        <EnterButton busy={busy} onClick={() => onWrite(sorted, words)}>
          {label}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
