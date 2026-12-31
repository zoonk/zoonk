"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { useExtracted } from "next-intl";
import {
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { SectionLabel } from "../_components/section-label";
import { useStopTitle } from "../_components/stop-copy";
import { StopPicture } from "../_components/stop-picture";
import { useLearnRoutes } from "../learn-context";
import { getStopKind } from "../session/set-stops";

const LABEL_ID = "next-stop-label";
const PICTURE_SIZE = 40;

/** The one thing to do next, the same one Learn leads with, which it opens. */
export function NextStopRow({ stop }: { stop: GoalStop }) {
  const t = useExtracted();
  const title = useStopTitle();
  const { learn } = useLearnRoutes();

  return (
    <section aria-labelledby={LABEL_ID} className="flex flex-col gap-1" data-slot="next-stop">
      <SectionLabel id={LABEL_ID}>{t("Up next")}</SectionLabel>
      <ListRowLink href={learn}>
        <ListRowLeading className="size-10">
          <StopPicture kind={getStopKind(stop)} picture={stop.picture} size={PICTURE_SIZE} />
        </ListRowLeading>
        <ListRowContent className="min-h-14">
          <ListRowTitle>{title(stop)}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </section>
  );
}
