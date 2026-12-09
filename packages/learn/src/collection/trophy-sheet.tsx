"use client";

import { type ChallengeWin } from "@zoonk/core/milestones/collection-contract";
import { TROPHY_TIERS, type Trophy } from "@zoonk/core/milestones/milestone-rules";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { ChallengeMedal } from "@zoonk/ui/components/challenge-medal";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted, useFormatter } from "next-intl";
import { Fragment } from "react";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { SheetHeader } from "../_components/sheet-header";
import { useFormatMomentDate } from "../_utils/iso-date";
import { useChallengeWinKindName, useChallengeWinsLabel } from "./collection-labels";

/** The wins read so far, newest first, and the way to read earlier ones while there are more. */
export type ChallengeWinList = {
  /** Null once every win is listed. */
  more: { busy: boolean; failed: boolean; show: () => void } | null;
  wins: readonly ChallengeWin[];
};

/** Each tier's medal joined to the next by a meter of the wins between them. */
function TrophyLadder({ count }: { count: number }) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <div className="flex w-full max-w-80 items-start" data-slot="trophy-ladder">
      {TROPHY_TIERS.map(({ at, tier }, index) => {
        const previous = TROPHY_TIERS[index - 1]?.at ?? 0;
        const reached = count >= at;

        return (
          <Fragment key={tier}>
            {index > 0 && (
              <Meter className="mx-2 mt-3.75 min-w-6 flex-1">
                <MeterFill
                  className="bg-success"
                  share={(count - previous) / Math.max(1, at - previous)}
                />
              </Meter>
            )}
            <span className="flex w-8 shrink-0 flex-col items-center gap-1">
              <ChallengeMedal
                className="size-8"
                label={
                  reached
                    ? undefined
                    : t({
                        description:
                          "A medal of the Challenge wins trophy not reached yet, with the wins it needs.",
                        message: "{count, plural, one {# win} other {# wins}}",
                        values: { count: at },
                      })
                }
                tier={tier}
                tone={reached ? "color" : "outline"}
              />
              <span
                aria-hidden="true"
                className="text-muted-foreground h-4 font-mono text-xs tabular-nums"
              >
                {reached ? "" : format.number(at)}
              </span>
            </span>
          </Fragment>
        );
      })}
    </div>
  );
}

/** A win's row: the fight's title, else its kind, else the day alone. */
function WinRow({ win }: { win: ChallengeWin }) {
  const formatDate = useFormatMomentDate();
  const kindName = useChallengeWinKindName();
  const date = formatDate(win.earnedAt);
  const name = win.title ?? (win.kind ? kindName(win.kind) : null);

  return (
    <ListRow>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{name ?? date}</ListRowTitle>
        </ListRowContent>
        {name && <ListRowTrailing>{date}</ListRowTrailing>}
      </ListRowBody>
    </ListRow>
  );
}

function WinRows({ list }: { list: ChallengeWinList }) {
  const t = useExtracted();

  return (
    <div className="flex w-full flex-col gap-4">
      <ListGroup>
        {list.wins.map((win) => (
          <WinRow key={win.id} win={win} />
        ))}
      </ListGroup>

      {list.more && (
        <div className="flex flex-col items-start gap-2">
          {list.more.failed && (
            <p className="text-muted-foreground text-sm" role="alert">
              {t("Couldn't load more wins. Try again.")}
            </p>
          )}
          <Button busy={list.more.busy} onClick={list.more.show} size="sm" variant="outline">
            {t({
              description: "A button under the list of challenge wins that loads older wins.",
              message: "Show earlier wins",
            })}
          </Button>
        </div>
      )}
    </div>
  );
}

/** The trophy: its medal at the tier reached, how many wins, the way to the next rim, every win. */
export function TrophySheet({
  list,
  onOpenChange,
  open,
  trophy,
}: {
  list: ChallengeWinList;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  trophy: Trophy;
}) {
  const format = useFormatter();
  const title = useChallengeWinsLabel();

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup data-slot="trophy-sheet">
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>

        <DrawerContent className="flex flex-col items-center gap-6 pt-2">
          <div className="flex flex-col items-center gap-2">
            <ChallengeMedal className="size-24" tier={trophy.tier} />
            <BigQuantity className="text-5xl">{format.number(trophy.count)}</BigQuantity>
          </div>

          <TrophyLadder count={trophy.count} />

          <WinRows list={list} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
