"use client";

import {
  type CollectionGlasses,
  type MilestoneWinsPage,
} from "@zoonk/core/milestones/collection-contract";
import { type Trophy } from "@zoonk/core/milestones/milestone-rules";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BuddyGlassesArt } from "@zoonk/ui/components/buddy-glasses-art";
import { ChallengeMedal } from "@zoonk/ui/components/challenge-medal";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { LEFT, untilNavigation } from "@zoonk/ui/lib/page-visit";
import { cn } from "@zoonk/ui/lib/utils";
import { type BuddyGlasses } from "@zoonk/utils/buddy";
import { safeAsync } from "@zoonk/utils/error";
import { CheckIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useId, useOptimistic, useState, useTransition } from "react";
import { DetailContent, DetailLayout } from "../_components/detail-page";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { useChangeSaveErrorMessage } from "../_components/save-error";
import { BuddyArt } from "../buddies/buddy-art";
import { useBuddyGlassesName } from "../buddies/buddy-labels";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useLearnRoutes } from "../learn-context";
import { LearnPageBar } from "../shell/learn-bar";
import { useGlassesActionLabel } from "./collection-labels";
import { type CollectionLinks, useCollectionOpen } from "./collection-open";
import { GlassesPreviewSheet } from "./glasses-preview-sheet";
import { TrophySheet } from "./trophy-sheet";
import { useChallengeWinsLabel } from "./use-challenge-wins-label";
import { useWinList } from "./use-win-list";

export type { CollectionLinks } from "./collection-open";

export type CollectionView = {
  glasses: CollectionGlasses[];
  next: BuddyGlasses | null;
  trophy: Trophy | null;
  worn: BuddyGlasses;
};

export type CollectionActions = {
  links: CollectionLinks;
  /** Null when the page couldn't be read. */
  readWins: (cursor: string) => Promise<MilestoneWinsPage | null>;
  /** Resolves to whether the buddy now wears the pair. */
  wear: (glasses: BuddyGlasses) => Promise<boolean>;
};

const TILE_CLASS =
  "press relative flex aspect-square items-center justify-center rounded-xl outline-none select-none [--press-scale:0.97] focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** Wearing a pair saves at once, the buddy already in it, and a save that fails says so. */
function useWornGlasses({
  initial,
  wear,
}: {
  initial: BuddyGlasses;
  wear: CollectionActions["wear"];
}) {
  const [worn, setWorn] = useOptimistic(initial);
  const [, startTransition] = useTransition();
  const failedMessage = useChangeSaveErrorMessage();

  const put = (glasses: BuddyGlasses) => {
    startTransition(async () => {
      setWorn(glasses);
      const { data: saved } = await safeAsync(() => untilNavigation(wear(glasses)));

      if (saved === LEFT) {
        return;
      }

      if (!saved) {
        showErrorToast(failedMessage);
      }
    });
  };

  return { put, worn };
}

/** The pair the buddy wears: an ink check in the tile's corner, never mistaken for keyboard focus's soft ring. */
function WornMark() {
  return (
    <span
      aria-hidden="true"
      className="bg-foreground text-background absolute inset-e-2 top-2 flex size-5 items-center justify-center rounded-full"
      data-slot="worn-mark"
    >
      <CheckIcon className="size-3" strokeWidth={3} />
    </span>
  );
}

function GlassesTile({
  onPreview,
  onWear,
  pair,
  worn,
}: {
  onPreview: () => void;
  onWear: () => void;
  pair: CollectionGlasses;
  worn: boolean;
}) {
  const t = useExtracted();
  const nameOf = useBuddyGlassesName();
  const name = nameOf(pair.glasses);

  if (!pair.owned) {
    return (
      <button
        aria-haspopup="dialog"
        aria-label={t({
          description:
            "A pair of the buddy's glasses not earned yet; pressing it shows the pair on the buddy and how to earn it. {name} is the pair's name.",
          message: "Preview {name}",
          values: { name },
        })}
        className={cn(
          TILE_CLASS,
          "border-input text-muted-foreground hover:bg-muted/50 border border-dashed",
        )}
        data-slot="glasses-tile"
        data-state="to-earn"
        onClick={onPreview}
        type="button"
      >
        <BuddyGlassesArt className="w-3/5" glasses={pair.glasses} tone="outline" />
      </button>
    );
  }

  return (
    <button
      aria-label={name}
      aria-pressed={worn}
      className={cn(
        TILE_CLASS,
        "bg-muted hover:bg-accent",
        worn && "inset-ring-foreground inset-ring-2",
      )}
      data-slot="glasses-tile"
      data-state={worn ? "worn" : "owned"}
      onClick={worn ? undefined : onWear}
      type="button"
    >
      <BuddyGlassesArt className="w-3/5" glasses={pair.glasses} />
      {worn && <WornMark />}
    </button>
  );
}

/**
 * One pair to go for next, as the action that earns it: the feature's own door, the one its sheet's
 * button opens. Trying the pair on stays on its tile.
 */
function NextRow({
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

  const content = (
    <>
      <ListRowLeading className="w-10">
        <BuddyGlassesArt
          className="text-muted-foreground w-10"
          glasses={pair.glasses}
          tone="outline"
        />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{label(pair.glasses)}</ListRowTitle>
      </ListRowContent>
    </>
  );

  return (
    <ListGroup>
      {"href" in door ? (
        <ListRowLink href={door.href}>{content}</ListRowLink>
      ) : (
        <ListRowButton
          aria-busy={door.pending || undefined}
          disabled={door.pending}
          onClick={door.open}
        >
          {content}
        </ListRowButton>
      )}
    </ListGroup>
  );
}

/** The medal and the wins beside the buddy, smaller than it, opening the trophy. */
function TrophyButton({ onOpen, trophy }: { onOpen: () => void; trophy: Trophy }) {
  const format = useFormatter();
  const label = useChallengeWinsLabel();

  return (
    <button
      aria-haspopup="dialog"
      className="press focus-visible:ring-ring/50 hover:bg-muted/50 flex max-w-full flex-col items-center gap-1 rounded-xl px-3 py-2 outline-none select-none [--press-scale:0.97] focus-visible:ring-[3px]"
      data-slot="collection-trophy"
      onClick={onOpen}
      type="button"
    >
      <ChallengeMedal className="mb-1 size-10" tier={trophy.tier} />
      <BigQuantity className="text-2xl">{format.number(trophy.count)}</BigQuantity>
      <span className="text-muted-foreground text-center text-sm text-balance">{label}</span>
    </button>
  );
}

/** Back to the buddy's tab, named as the way back names it everywhere. */
export function CollectionBar() {
  const t = useExtracted();
  const routes = useLearnRoutes();

  return <LearnPageBar back={{ href: routes.buddy }} title={t("Collection")} />;
}

/**
 * The buddy wearing its pair, the trophy beside it once there's a win, every pair the learner has
 * or can earn, and the one to go for next.
 */
export function CollectionScreen({
  actions,
  buddy,
  collection,
  firstWins,
}: {
  actions: CollectionActions;
  buddy: LearnBuddy;
  collection: CollectionView;
  firstWins: MilestoneWinsPage;
}) {
  const t = useExtracted();
  const titleId = useId();
  const { put, worn } = useWornGlasses({ initial: collection.worn, wear: actions.wear });
  const [previewing, setPreviewing] = useState<BuddyGlasses | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [trophyOpen, setTrophyOpen] = useState(false);
  const wins = useWinList({ first: firstWins, read: actions.readWins });
  const look: LearnBuddy = { ...buddy, glasses: worn };
  const next = collection.glasses.find((pair) => pair.glasses === collection.next && !pair.owned);

  const preview = (glasses: BuddyGlasses) => {
    setPreviewing(glasses);
    setPreviewOpen(true);
  };

  return (
    <DetailLayout
      bar={<CollectionBar />}
      className="flex-1"
      data-slot="collection"
      measure="column"
    >
      <DetailHero>
        <DetailHeroText>
          <DetailTitle>{t("Collection")}</DetailTitle>
        </DetailHeroText>
      </DetailHero>

      <DetailContent>
        <div
          className={cn(
            "items-center gap-6",
            collection.trophy ? "grid grid-cols-2 justify-items-center" : "flex justify-center",
          )}
          data-slot="collection-hero"
        >
          <BuddyArt buddy={look} className="[--buddy-height:11rem]" expression="happy" fit="ink" />
          {collection.trophy && (
            <TrophyButton onOpen={() => setTrophyOpen(true)} trophy={collection.trophy} />
          )}
        </div>

        <PageSection aria-labelledby={titleId}>
          <PageSectionHeader>
            <PageSectionTitle id={titleId}>{t("Glasses")}</PageSectionTitle>
          </PageSectionHeader>

          <div className="grid grid-cols-4 gap-3 sm:grid-cols-6" data-slot="collection-glasses">
            {collection.glasses.map((pair) => (
              <GlassesTile
                key={pair.glasses}
                onPreview={() => preview(pair.glasses)}
                onWear={() => put(pair.glasses)}
                pair={pair}
                worn={pair.glasses === worn}
              />
            ))}
          </div>
        </PageSection>

        {next && <NextRow buddy={buddy} links={actions.links} pair={next} />}
      </DetailContent>

      <GlassesPreviewSheet
        buddy={look}
        links={actions.links}
        onOpenChange={setPreviewOpen}
        open={previewOpen}
        pair={collection.glasses.find((pair) => pair.glasses === previewing) ?? null}
      />

      {collection.trophy && (
        <TrophySheet
          list={wins}
          onOpenChange={setTrophyOpen}
          open={trophyOpen}
          trophy={collection.trophy}
        />
      )}
    </DetailLayout>
  );
}
