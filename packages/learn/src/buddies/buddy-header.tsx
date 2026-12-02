"use client";

import { type ActorHandle, type BuddyActName } from "@zoonk/ui/components/buddy-actor";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { ZapIcon } from "lucide-react";
import { useExtracted } from "next-intl";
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

/** Its Energy as a meter, opening the Energy page; a dash before the first lesson. */
function BuddyEnergyMeter({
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
    <LearnLink
      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex items-center gap-2 rounded-md font-mono text-xs tabular-nums outline-none focus-visible:ring-[3px]"
      data-slot="buddy-energy"
      href={href}
      prefetch="intent"
    >
      <ZapIcon aria-hidden="true" className="text-energy size-4 shrink-0" />
      <span className="sr-only">{t("{buddy}'s Energy", { buddy: name })}</span>
      <Meter
        as="span"
        className="w-24 group-has-[[data-slot=message][data-align=end]]/buddy:w-20 sm:w-36"
      >
        {energy !== null && <MeterFill as="span" className="bg-energy" share={energy / PERCENT} />}
      </Meter>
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
  energyHref,
  faceRef,
  name,
  nameMenu,
}: {
  buddy: LearnBuddy;
  /** Without it, the Energy stays off the header, as before the learner has a goal. */
  energyHref?: string;
  faceRef?: React.Ref<ActorHandle<BuddyActName>>;
  name: string;
  nameMenu: React.ReactNode;
}) {
  return (
    <header
      className="flex flex-col items-center gap-2 pt-2 group-has-[[data-slot=message][data-align=end]]/buddy:flex-row group-has-[[data-slot=message][data-align=end]]/buddy:gap-2.5 group-has-[[data-slot=message][data-align=end]]/buddy:border-b group-has-[[data-slot=message][data-align=end]]/buddy:pt-0 group-has-[[data-slot=message][data-align=end]]/buddy:pb-3"
      data-slot="buddy-header"
    >
      <BuddyArt
        buddy={buddy}
        className="mb-1 [--buddy-height:7.5rem] group-has-[[data-slot=message][data-align=end]]/buddy:hidden"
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
      {energyHref && <BuddyEnergyMeter energy={buddy.energy} href={energyHref} name={name} />}
    </header>
  );
}

export function BuddyHeaderName({ children, className }: { children: string; className?: string }) {
  return <h1 className={cn("text-xl font-semibold tracking-tight", className)}>{children}</h1>;
}
