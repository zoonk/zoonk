"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { CloserMark, useCloserState } from "../_components/closer-row";
import {
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { useFormatDuration } from "../_utils/time-format";
import { useUnitCallName } from "../language/conversation/use-unit-call-name";
import { usePathList } from "./path-list-context";
import { type PathChapterView } from "./path-stages";

type UnitCall = NonNullable<PathChapterView["unitCall"]>;

function UnitCallContent({ call }: { call: UnitCall }) {
  const name = useUnitCallName()(call);
  const formatDuration = useFormatDuration();
  const stateLabel = useCloserState()(call.state);
  const settled = call.state !== "todo";

  return (
    <>
      <ListRowLeading>
        <CloserMark kind="call" state={call.state} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className={cn("line-clamp-2", settled && "text-muted-foreground")}>
            {name.title}
            {name.situation && (
              <span className="text-muted-foreground">
                {" · "}
                {name.situation}
              </span>
            )}
            {stateLabel && <span className="sr-only">{stateLabel}</span>}
          </ListRowTitle>
        </ListRowContent>
        {!settled && <ListRowTrailing>{formatDuration(call.minutes)}</ListRowTrailing>}
      </ListRowBody>
    </>
  );
}

/** A unit's call on the path; one under way opens where it was left. */
export function UnitCallRow({ call }: { call: UnitCall }) {
  const { links } = usePathList();

  if (links && call.block && call.state === "todo") {
    return (
      <ListRowLink end={false} href={links.call(call.block)}>
        <UnitCallContent call={call} />
      </ListRowLink>
    );
  }

  return (
    <ListRow>
      <UnitCallContent call={call} />
    </ListRow>
  );
}
