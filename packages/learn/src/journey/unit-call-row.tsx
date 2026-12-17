"use client";

import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { KindIcon } from "../_components/kind-tile";
import { ListRowChevronSpace } from "../_components/list-group";
import { DoneMark, SkippedMark } from "../_components/status-mark";
import { useFormatDuration } from "../_utils/time-format";
import { useUnitCallName } from "../language/conversation/use-unit-call-name";
import { LearnLink } from "../learn-link";
import { type JourneyPathLinks } from "./journey-links";
import { PATH_ROW_CLASS, PATH_ROW_LEADING_CLASS, PathRowBody } from "./path-rows";
import { type PathChapterView } from "./path-stages";
import { type RailState, railProps } from "./rail";

type UnitCall = NonNullable<PathChapterView["unitCall"]>;

const OPEN_ROW_CLASS = cn(PATH_ROW_CLASS, "hover:bg-muted/70");

function UnitCallMark({ call }: { call: UnitCall }) {
  if (call.state === "done") {
    return (
      <span className="bg-background rounded-full">
        <DoneMark />
      </span>
    );
  }

  if (call.state === "skipped") {
    return (
      <span className="bg-background flex size-4 items-center justify-center rounded-full">
        <SkippedMark />
      </span>
    );
  }

  return (
    <span className="bg-background flex size-4 items-center justify-center rounded-full">
      <KindIcon kind="conversation" />
    </span>
  );
}

function useStateLabel() {
  const t = useExtracted();

  return function stateLabel(call: UnitCall): string | null {
    if (call.state === "done") {
      return t(", done");
    }

    return call.state === "skipped" ? t(", skipped") : null;
  };
}

function UnitCallContent({ call }: { call: UnitCall }) {
  const name = useUnitCallName()(call);
  const formatDuration = useFormatDuration();
  const stateLabel = useStateLabel()(call);
  const settled = call.state !== "todo";

  return (
    <>
      <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
        <UnitCallMark call={call} />
      </span>
      <PathRowBody
        value={
          settled ? null : (
            <span className="text-muted-foreground font-mono text-xs tabular-nums">
              {formatDuration(call.minutes)}
            </span>
          )
        }
      >
        <span className={cn("line-clamp-2", settled && "text-muted-foreground")}>
          <span className="font-medium">{name.title}</span>
          {name.situation && (
            <span className="text-muted-foreground">
              {" · "}
              {name.situation}
            </span>
          )}
          {stateLabel && <span className="sr-only">{stateLabel}</span>}
        </span>
      </PathRowBody>
    </>
  );
}

export function UnitCallRow({
  call,
  links,
  rail,
}: {
  call: UnitCall;
  links: JourneyPathLinks;
  rail: RailState | null;
}) {
  if (call.block && call.state === "todo") {
    return (
      <LearnLink
        className={OPEN_ROW_CLASS}
        data-slot="path-row"
        href={links.call(call.block)}
        {...railProps(rail)}
      >
        <UnitCallContent call={call} />
        <RowChevron />
      </LearnLink>
    );
  }

  return (
    <div className={PATH_ROW_CLASS} data-slot="path-row" {...railProps(rail)}>
      <UnitCallContent call={call} />
      <ListRowChevronSpace />
    </div>
  );
}
