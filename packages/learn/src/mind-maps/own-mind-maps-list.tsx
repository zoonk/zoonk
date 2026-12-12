"use client";

import { type OwnMindMapView } from "@zoonk/core/mind-maps/own-map-contract";
import { Button } from "@zoonk/ui/components/button";
import { DetailHero, DetailTitle } from "@zoonk/ui/components/detail";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DetailContent, DetailLayout } from "../_components/detail-page";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { SheetHeader } from "../_components/sheet-header";
import { TITLE_ROW_CLASS } from "../_components/title-row";
import { LearnPageBar } from "../shell/learn-bar";
import { MindMapSlot } from "./mind-map-slot";

/** What the row says under the title: that it's on its way, or who can open it when only the learner can. */
function useRowState(map: OwnMindMapView): string | null {
  const t = useExtracted();

  if (map.status === "reading" || map.status === "drawing") {
    return t({
      description: "Under a mind map in the learner's list while it's still being made.",
      message: "Being made",
    });
  }

  if (map.visibility !== "private") {
    return null;
  }

  return map.shareCode
    ? t({
        description:
          "Under a mind map in the learner's list that only they can open, made from their own material, whose link they shared: anyone with the link can see it.",
        message: "Shared by link",
      })
    : t({
        description:
          "Under a mind map in the learner's list made from their own material: only they can open it.",
        message: "Only you can see it",
      });
}

function OwnMapRow({ href, map }: { href: string; map: OwnMindMapView }) {
  const t = useExtracted();
  const state = useRowState(map);

  return (
    <ListRowLink href={href}>
      <ListRowLeading className="py-2">
        <MindMapSlot filled thumbnailUrl={map.image?.thumbnailUrl ?? null} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{map.title ?? map.words ?? t("Your mind map")}</ListRowTitle>
        {state && <ListRowDescription>{state}</ListRowDescription>}
      </ListRowContent>
    </ListRowLink>
  );
}

/**
 * "New map": the maker's box in a sheet, over the list it adds to. It ends the page's title row, as
 * a page's own action does where no bar holds it.
 */
function NewMapSheet({ maker }: { maker: React.ReactNode }) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);

  const title = t({
    description: "A button and a sheet's title: make a new mind map.",
    message: "New map",
  });

  return (
    <>
      <Button
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => setOpen(true)}
        size="sm"
        variant="outline"
      >
        {title}
      </Button>

      <Drawer onOpenChange={setOpen} open={open}>
        <DrawerPopup data-slot="new-mind-map">
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pt-2 pb-6">{maker}</DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}

/**
 * The maps a learner made, reused or saved from a link, newest first. With none yet, the maker's
 * box is the list's place.
 */
export function OwnMindMapsList({
  href,
  maker,
  maps,
}: {
  href: (id: string) => string;
  maker: React.ReactNode;
  maps: readonly OwnMindMapView[];
}) {
  const t = useExtracted();

  if (maps.length === 0) {
    return <div className="max-w-xl">{maker}</div>;
  }

  return (
    <ListGroup aria-label={t("Your maps")} as="ul">
      {maps.map((map) => (
        <li key={map.id}>
          <OwnMapRow href={href(map.id)} map={map} />
        </li>
      ))}
    </ListGroup>
  );
}

/** A title and the page's "New map" at its end, which the maker inline under it makes needless. */
export function MindMapsTitle({ maker, newMap }: { maker: React.ReactNode; newMap: boolean }) {
  const t = useExtracted();

  return (
    <DetailHero>
      <div className={TITLE_ROW_CLASS}>
        <DetailTitle>{t("Mind maps")}</DetailTitle>
        {newMap && (
          <div>
            <NewMapSheet maker={maker} />
          </div>
        )}
      </div>
    </DetailHero>
  );
}

/** The Mind maps page of a learner whose goal has no chapters: only the maps they made. */
export function OwnMindMapsScreen({
  back,
  href,
  listed,
  maker,
  maps,
}: {
  back: string;
  href: (id: string) => string;
  listed: boolean;
  maker: React.ReactNode;
  maps: readonly OwnMindMapView[];
}) {
  const t = useExtracted();

  return (
    <DetailLayout
      bar={
        <LearnPageBar
          back={{ href: back }}
          listed={listed ? "learner" : undefined}
          root
          title={t("Mind maps")}
        />
      }
      data-slot="own-mind-maps"
    >
      <MindMapsTitle maker={maker} newMap={maps.length > 0} />
      <DetailContent>
        <OwnMindMapsList href={href} maker={maker} maps={maps} />
      </DetailContent>
    </DetailLayout>
  );
}
