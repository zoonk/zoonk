"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { useExtracted } from "next-intl";
import { KindMark } from "./kind-tile";
import { ListRowContent, ListRowLeading, ListRowLink, ListRowTitle } from "./list-group";
import { StepStartRow } from "./step-open-failed";
import { useStopTitle } from "./stop-copy";
import { type StopOpen } from "./stop-row";

/** A lesson that came back, offered over the block it isn't part of. */
export function ReturningRow({ open, stop }: { open: StopOpen; stop: GoalStop }) {
  const t = useExtracted();
  const title = useStopTitle();

  const children = (
    <>
      <ListRowLeading>
        <KindMark kind="review" />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>
          {title(stop)}
          <span className="sr-only">
            {t({
              description:
                "Read aloud after a lesson's title: the learner studied it before, and it's offered to study again.",
              message: ", to study again",
            })}
          </span>
        </ListRowTitle>
      </ListRowContent>
    </>
  );

  return (
    <div data-slot="returning-row">
      {"href" in open ? (
        <ListRowLink href={open.href} lessonWritten={open.lessonWritten} prefetch={open.prefetch}>
          {children}
        </ListRowLink>
      ) : (
        <StepStartRow start={open.start}>{children}</StepStartRow>
      )}
    </div>
  );
}
