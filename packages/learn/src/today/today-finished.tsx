"use client";

import { type NextLevelOffer } from "@zoonk/core/sets/set-contract";
import { PartyPopperIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Stage } from "../_components/stage";
import { NextLevelScreen } from "../session/story/story-next-level";
import { useTodayScreen } from "./today-context";
import { TodayHeading } from "./today-heading";
import { TodayStatusLine, TodayStatusSentence } from "./today-status-line";

/** A finished goal's Today: under its title, the way on as the story of its last stop offered it. */
export function TodayFinished({ offer }: { offer: NextLevelOffer | null }) {
  const t = useExtracted();
  const { actions } = useTodayScreen();

  if (!offer || (offer.kind === "related" && offer.courses.length === 0)) {
    return (
      <>
        <TodayHeading />
        <div className="mt-5">
          <TodayStatusLine icon={<PartyPopperIcon />}>
            <TodayStatusSentence>{t("You finished your plan.")}</TodayStatusSentence>
          </TodayStatusLine>
        </div>
      </>
    );
  }

  return (
    <>
      <TodayHeading />
      <Stage
        align="start"
        className="mx-0 max-w-none grid-rows-[0_auto_auto_auto_auto_1fr] overflow-visible px-0 pb-0"
        data-slot="today-finished"
      >
        <NextLevelScreen courseHref={actions.courseHref} offer={offer} titleLevel="h2" />
      </Stage>
    </>
  );
}
