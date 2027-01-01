"use client";

import { getKindPicture } from "@/components/look/kind-stickers";
import { KindPicture } from "@/components/look/picture";
import { SchoolCover } from "@/components/look/school-cover";
import { WaitingCards, type WaitingThing } from "@/components/look/waiting-cards";
import { getRoundPath } from "@/lib/rounds/round-paths";
import { type getTownTests } from "@zoonk/core/schools/rounds/town-tests";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { ProgressRing } from "@zoonk/learn/_components/progress-ring";
import { useExtracted } from "next-intl";

type Tests = Awaited<ReturnType<typeof getTownTests>>["tests"];

const THIN_RING = 5;

/** How many classes took a test, of all that have it. It never says which one hasn't. */
export function useTookIt() {
  const t = useExtracted();

  return ({ done, of }: { done: number; of: number }) =>
    t({
      description: "How many classes took a test, of all that have it.",
      message: "{done, number} of {of, plural, one {# class} other {# classes}} took it",
      values: { done, of },
    });
}

/** A test many classes are taking, as a card among what waits. */
export function useTestThing() {
  const sayTook = useTookIt();

  return (test: Tests[number]): WaitingThing => ({
    key: test.roundId,
    line: sayTook(test),
    open: { href: getRoundPath(test.roundId) },
    picture: getKindPicture("test"),
    title: test.title,
  });
}

/** The test many classes are taking now, and any others beside it. */
export function RoundCovers({ tests }: { tests: Tests }) {
  const t = useExtracted();
  const sayTook = useTookIt();
  const toThing = useTestThing();
  const [first, ...others] = tests;

  return (
    first && (
      <CoverShelf>
        <SchoolCover
          actions={
            <EnterLink href={getRoundPath(first.roundId)} size="lg">
              {t({ description: "[button] Opens a test many classes take.", message: "See it" })}
            </EnterLink>
          }
          art={
            <ProgressRing
              className="size-28 lg:size-36"
              share={first.of > 0 ? first.done / first.of : 0}
              strokeWidth={THIN_RING}
            >
              <KindPicture className="size-14 lg:size-18" kind="test" />
            </ProgressRing>
          }
          line={sayTook(first)}
          title={first.title}
        />
        <WaitingCards moreHref="/results" things={others.map((test) => toThing(test))} />
      </CoverShelf>
    )
  );
}
