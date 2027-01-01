"use client";

import { KindPicture } from "@/components/look/picture";
import { ThingHead } from "@/components/look/thing-head";
import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useTestDays } from "../tests/use-test-days";
import { RoundClasses } from "./round-classes";
import { GivenRoundMenu } from "./round-menu";
import { RoundTestsSheet } from "./round-tests-sheet";
import { useTookIt } from "./use-took-it";
import { WrongKeys } from "./wrong-keys";

type Progress = NonNullable<RoundPage["progress"]>;

/** How many classes took it, which ones, and what it asked. */
export function GivenRound({
  back,
  page,
}: {
  back: { href: string; label: string };
  page: RoundPage & { progress: Progress };
}) {
  const t = useExtracted();
  const showDays = useTestDays();
  const sayTook = useTookIt();
  const [isOpen, setIsOpen] = useState(false);

  const {
    progress,
    round: { firstDay, isOver, lastDay, title, today },
  } = page;

  return (
    <PlaceChildPage
      actions={<GivenRoundMenu page={page} />}
      back={back}
      bar={
        <BottomBar>
          <EnterButton onClick={() => setIsOpen(true)} type="button">
            {t({
              description: "[button] Opens the questions of a test classes are taking.",
              message: "See the questions",
            })}
          </EnterButton>
        </BottomBar>
      }
      header={
        <ThingHead
          art={<KindPicture className="size-full" kind="test" />}
          line={
            <FactSegments
              facts={[
                sayTook(progress),
                !isOver && lastDay && showDays({ day: lastDay, opensOn: firstDay, today }),
              ]}
            />
          }
          title={title}
        />
      }
    >
      <WrongKeys keys={page.keysToCheck} />
      <RoundClasses page={page} />
      {isOpen && <RoundTestsSheet onClose={() => setIsOpen(false)} page={page} />}
    </PlaceChildPage>
  );
}
