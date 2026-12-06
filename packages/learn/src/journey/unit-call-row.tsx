"use client";

import { type PlanUnitCallView } from "@zoonk/core/plans/plan-view-contract";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { KindIcon } from "../_components/kind-tile";
import { ListRowChevronSpace } from "../_components/list-group";
import { SheetHeader } from "../_components/sheet-header";
import { DoneMark, SkippedMark } from "../_components/status-mark";
import { SubscribeMainLink } from "../_components/subscribe-gate";
import { useFormatDuration } from "../_utils/time-format";
import { useChallengeCallGateTitle } from "../language/conversation/challenge-call-gate";
import { useUnitCallName } from "../language/conversation/use-unit-call-name";
import { LearnLink } from "../learn-link";
import { type JourneyPathLinks } from "./journey-links";
import { PATH_ROW_CLASS, PATH_ROW_LEADING_CLASS, PathRowBody } from "./journey-phase-events";
import { type RailState, railProps } from "./rail";

const OPEN_ROW_CLASS = cn(PATH_ROW_CLASS, "hover:bg-muted/70");

function UnitCallMark({ call }: { call: PlanUnitCallView }) {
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

  return function stateLabel(call: PlanUnitCallView): string | null {
    if (call.state === "done") {
      return t(", done");
    }

    return call.state === "skipped" ? t(", skipped") : null;
  };
}

function UnitCallContent({ call }: { call: PlanUnitCallView }) {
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
        <span className={cn("line-clamp-2", (settled || call.locked) && "text-muted-foreground")}>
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

/** A locked call opens what it needs: a subscription, and that the plan goes on without it. */
function LockedUnitCallRow({ call, rail }: { call: PlanUnitCallView; rail: RailState | null }) {
  const t = useExtracted();
  const title = useChallengeCallGateTitle();

  return (
    <Drawer>
      <DrawerTrigger
        render={
          <button
            className={OPEN_ROW_CLASS}
            data-slot="path-row"
            type="button"
            {...railProps(rail)}
          />
        }
      >
        <UnitCallContent call={call} />
        <LockIcon
          aria-hidden="true"
          className="text-muted-foreground size-4 shrink-0"
          data-slot="path-row-lock"
        />
      </DrawerTrigger>

      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="text-muted-foreground pt-2 text-sm">
          {t("Your plan goes on without it.")}
        </DrawerContent>
        <DrawerFooter>
          <SubscribeMainLink />
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}

/**
 * A unit's call, right after its unit: it opens its setup only while a day holds it, a locked one
 * says what it needs, and otherwise it only says it's there.
 */
export function UnitCallRow({
  call,
  links,
  rail,
}: {
  call: PlanUnitCallView;
  links: JourneyPathLinks | null;
  rail: RailState | null;
}) {
  if (call.locked && call.state === "todo") {
    return <LockedUnitCallRow call={call} rail={rail} />;
  }

  if (links && call.block && call.state === "todo") {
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
