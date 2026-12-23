"use client";

import { getTrophy } from "@zoonk/core/milestones/milestone-rules";
import { type ActorHandle, type BuddyActName } from "@zoonk/ui/components/buddy-actor";
import { ChallengeMedal } from "@zoonk/ui/components/challenge-medal";
import { EnergyBattery } from "@zoonk/ui/components/energy-battery";
import { cn } from "@zoonk/ui/lib/utils";
import { GlassesIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useId } from "react";
import { useFormatShare } from "../_utils/percent";
import { LearnLink } from "../learn-link";
import { BuddyArt } from "./buddy-art";
import { type LearnBuddy } from "./use-buddy-name";

/**
 * `-mb-12` takes back the page's bottom padding, since the composer has its own. Once the learner
 * has said something, the header beneath shrinks to one row over the conversation.
 */
export const BUDDY_COLUMN_CLASS =
  "group/buddy max-w-column mx-auto -mb-12 flex w-full flex-1 flex-col gap-5 lg:-mb-16";

const PERCENT = 100;

const HEADER_LINK_CLASS =
  "text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex min-h-control min-w-control items-center justify-center rounded-md font-mono text-xs tabular-nums outline-none focus-visible:ring-[3px]";

export type BuddyCollectionCounts = { pairs: number; wins: number };

/** The pairs the learner owns and, once there's one, the challenges won, opening the collection. */
function BuddyCollectionDoor({
  collection,
  href,
}: {
  collection: BuddyCollectionCounts;
  href: string;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const trophy = getTrophy(collection.wins);

  const description = useId();

  const said = [
    t({
      description: "How many pairs of glasses the buddy owns, read out on the collection's button.",
      message: "{count, plural, one {# pair of glasses} other {# pairs of glasses}}",
      values: { count: collection.pairs },
    }),
    trophy &&
      t({
        description:
          "How many fights against the Trickster the learner has won, read out on the collection's button.",
        message: "{count, plural, one {# fight won} other {# fights won}}",
        values: { count: trophy.count },
      }),
  ];

  return (
    <>
      <LearnLink
        aria-describedby={description}
        className={cn(HEADER_LINK_CLASS, "gap-4")}
        data-slot="buddy-collection"
        href={href}
      >
        <span className="sr-only">{t("Collection")}</span>
        <span className="flex items-center gap-1.5">
          <GlassesIcon aria-hidden="true" className="size-4" />
          {format.number(collection.pairs)}
        </span>
        {trophy && (
          <span className="flex items-center gap-1.5">
            <ChallengeMedal className="size-4" tier={trophy.tier} />
            {format.number(trophy.count)}
          </span>
        )}
      </LearnLink>
      <span hidden id={description}>
        {said.filter(Boolean).join(", ")}
      </span>
    </>
  );
}

/** Its Energy as a battery, opening the Energy page; a dash before the first lesson. */
function BuddyEnergy({
  energy,
  href,
  name,
}: {
  energy: number | null;
  href: string;
  name: string;
}) {
  const t = useExtracted();
  const formatShare = useFormatShare();

  return (
    <LearnLink className={cn(HEADER_LINK_CLASS, "gap-2")} data-slot="buddy-energy" href={href}>
      <span className="sr-only">{t("{buddy}’s Energy", { buddy: name })}</span>
      <EnergyBattery
        className="w-8 group-has-[[data-slot=message][data-align=end]]/buddy:w-7"
        share={energy === null ? 0 : energy / PERCENT}
      />
      <span className="w-9">{energy === null ? "–" : formatShare(energy / PERCENT)}</span>
    </LearnLink>
  );
}

/**
 * The buddy standing over its name and Energy while the conversation is only its hello; a face in
 * one row once the learner says something. `nameMenu` is the name, holding the buddy's settings.
 */
export function BuddyHeader({
  buddy,
  collection,
  energyHref,
  faceRef,
  name,
  nameMenu,
}: {
  buddy: LearnBuddy;
  /** The collection's door, beside the Energy; absent where the learner has no collection to open. */
  collection?: { counts: BuddyCollectionCounts; href: string };
  /** Without it, the Energy stays off the header, as before the learner has a goal. */
  energyHref?: string;
  faceRef?: React.Ref<ActorHandle<BuddyActName>>;
  name: string;
  nameMenu: React.ReactNode;
}) {
  return (
    <header
      className="flex flex-col items-center gap-2 pt-2 group-has-[[data-slot=message][data-align=end]]/buddy:flex-row group-has-[[data-slot=message][data-align=end]]/buddy:flex-wrap group-has-[[data-slot=message][data-align=end]]/buddy:gap-2.5 group-has-[[data-slot=message][data-align=end]]/buddy:border-b group-has-[[data-slot=message][data-align=end]]/buddy:pt-0 group-has-[[data-slot=message][data-align=end]]/buddy:pb-3 [@media(max-height:44rem)]:gap-0 [@media(max-height:44rem)]:pt-0"
      data-slot="buddy-header"
    >
      <BuddyArt
        buddy={buddy}
        className="mb-1 [--buddy-height:min(7.5rem,20dvh)] group-has-[[data-slot=message][data-align=end]]/buddy:hidden"
        fit="ink"
      />
      <BuddyArt
        buddy={buddy}
        className="hidden size-9 shrink-0 group-has-[[data-slot=message][data-align=end]]/buddy:block"
        ref={faceRef}
        view="face"
      />
      <div className="min-w-0 group-has-[[data-slot=message][data-align=end]]/buddy:me-auto">
        {nameMenu}
      </div>
      {(collection || energyHref) && (
        <div
          className="flex max-w-full flex-wrap items-center justify-center gap-x-2"
          data-slot="buddy-header-readouts"
        >
          {collection && (
            <BuddyCollectionDoor collection={collection.counts} href={collection.href} />
          )}
          {energyHref && <BuddyEnergy energy={buddy.energy} href={energyHref} name={name} />}
        </div>
      )}
    </header>
  );
}

export function BuddyHeaderName({ children, className }: { children: string; className?: string }) {
  return <h1 className={cn("text-xl font-semibold tracking-tight", className)}>{children}</h1>;
}
