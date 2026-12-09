"use client";

import { type NextLevelOffer } from "@zoonk/core/sets/set-contract";
import { PartyPopperIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Stage } from "../_components/stage";
import { NextLevelScreen } from "../session/story/story-next-level";
import { useTodayScreen } from "./today-context";
import { TodayHeading } from "./today-heading";
import { TodayStatusLine, TodayStatusSentence } from "./today-status-line";

/** A finished goal's Today: the way on is the page, as the story of its last stop offered it. */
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
    <Stage
      align="start"
      className="mx-0 max-w-none overflow-visible px-0 pb-0"
      data-slot="today-finished"
    >
      <NextLevelScreen courseHref={actions.courseHref} offer={offer} />
    </Stage>
  );
}
