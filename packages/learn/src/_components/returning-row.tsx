"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { useExtracted } from "next-intl";
import { KindMark } from "./kind-tile";
import {
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "./list-group";
import { StepOpenFailed } from "./step-open-failed";
import { useStopTitle } from "./stop-copy";
import { type StopOpen } from "./stop-row";
import { useStopStart } from "./use-stop-start";

function ReturningStart({
  children,
  start,
}: {
  children: React.ReactNode;
  start: () => Promise<boolean>;
}) {
  const { failed, open, pending } = useStopStart(start);

  return (
    <>
      <ListRowButton aria-busy={pending || undefined} disabled={pending} onClick={open}>
        {children}
      </ListRowButton>
      {failed && <StepOpenFailed className="-mt-0.5 pb-2.75 pl-7" />}
    </>
  );
}

/** A lesson that came back, offered over the block it isn't part of. */
export function ReturningRow({ open, stop }: { open: StopOpen; stop: GoalStop }) {
  const t = useExtracted();
  const title = useStopTitle();

  const content = (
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
          {content}
        </ListRowLink>
      ) : (
        <ReturningStart start={open.start}>{content}</ReturningStart>
      )}
    </div>
  );
}
