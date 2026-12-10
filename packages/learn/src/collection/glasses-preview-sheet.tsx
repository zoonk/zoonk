"use client";

import { type CollectionGlasses } from "@zoonk/core/milestones/collection-contract";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { EnterButton, EnterLink } from "../_components/enter-button";
import { SheetHeader } from "../_components/sheet-header";
import { BuddyArt } from "../buddies/buddy-art";
import { BuddyGlassesHowToEarn, BuddyGlassesName } from "../buddies/buddy-labels";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { COUNTED_GLASSES, useGlassesActionLabel } from "./collection-labels";
import { type CollectionLinks, useCollectionOpen } from "./collection-open";

/** The bar and its count alone: the line under the title already says what it counts. */
function PairMeter({ pair }: { pair: CollectionGlasses }) {
  const t = useExtracted();
  const { current, glasses, target } = pair;

  if (!COUNTED_GLASSES.has(glasses) || current === undefined || !target) {
    return null;
  }

  return (
    <div className="flex w-full max-w-60 flex-col items-center gap-2" data-slot="pair-meter">
      <Meter className="w-full">
        <MeterFill className="bg-success" share={current / target} />
      </Meter>
      <span className="text-muted-foreground font-mono text-xs tabular-nums">
        {t("{done} of {total}", { done: String(current), total: String(target) })}
      </span>
    </div>
  );
}

function PairStart({
  buddy,
  links,
  pair,
}: {
  buddy: LearnBuddy;
  links: CollectionLinks;
  pair: CollectionGlasses;
}) {
  const label = useGlassesActionLabel(buddy);
  const door = useCollectionOpen({ links, opens: pair.opens });

  if (!door) {
    return null;
  }

  return "href" in door ? (
    <EnterLink href={door.href} size="lg">
      {label(pair.glasses)}
    </EnterLink>
  ) : (
    <EnterButton busy={door.pending} onClick={door.open} size="lg" type="button">
      {label(pair.glasses)}
    </EnterButton>
  );
}

/**
 * A pair still to earn, tried on by the learner's own buddy: its name, how to earn it, how far a
 * counted one has come, and the feature's own start. A paid feature looks like any other: its gate
 * shows only when the learner tries it.
 */
export function GlassesPreviewSheet({
  buddy,
  links,
  onOpenChange,
  open,
  pair,
}: {
  buddy: LearnBuddy;
  links: CollectionLinks;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  /** The last pair opened, kept while the sheet slides away. */
  pair: CollectionGlasses | null;
}) {
  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup data-slot="glasses-preview">
        {pair && (
          <>
            <SheetHeader>
              <DrawerTitle>
                <BuddyGlassesName glasses={pair.glasses} />
              </DrawerTitle>
              <DrawerDescription>
                <BuddyGlassesHowToEarn buddy={buddy} glasses={pair.glasses} />
              </DrawerDescription>
            </SheetHeader>

            <DrawerContent className="flex flex-col items-center gap-6 pt-4">
              <BuddyArt
                buddy={{ ...buddy, glasses: pair.glasses }}
                className="[--buddy-height:11rem]"
                expression="happy"
                fit="ink"
              />
              <PairMeter pair={pair} />
            </DrawerContent>

            {pair.opens && (
              <DrawerFooter>
                <PairStart buddy={buddy} links={links} pair={pair} />
              </DrawerFooter>
            )}
          </>
        )}
      </DrawerPopup>
    </Drawer>
  );
}
