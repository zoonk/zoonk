"use client";

import { cn } from "@zoonk/ui/lib/utils";
import {
  ListRow,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { StepOpenFailed } from "../_components/step-open-failed";
import { type useMissionOpen } from "./mission-links";

/**
 * Named by its words on screen, which voice control users say to press it; a label of its own would
 * leave them out.
 */
export function MissionListRow({
  mark,
  muted,
  name,
  stateLabel,
  target,
}: {
  mark: React.ReactNode;
  muted: boolean;
  name: string;
  stateLabel: string | undefined;
  target: ReturnType<typeof useMissionOpen>;
}) {
  const content = (
    <>
      <ListRowLeading>{mark}</ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className={cn(muted && "text-muted-foreground")}>
            {name}
            {stateLabel && <span className="sr-only">{stateLabel}</span>}
          </ListRowTitle>
        </ListRowContent>
      </ListRowBody>
    </>
  );

  if (!target) {
    return <ListRow>{content}</ListRow>;
  }

  if ("href" in target) {
    return (
      <ListRowLink href={target.href} onClick={target.onOpen} prefetch>
        {content}
      </ListRowLink>
    );
  }

  return (
    <>
      <ListRowButton
        aria-busy={target.pending || undefined}
        disabled={target.pending}
        onClick={target.open}
      >
        {content}
      </ListRowButton>

      {target.failed && <StepOpenFailed className="-mt-0.5 pb-2.75 pl-7" />}
    </>
  );
}
