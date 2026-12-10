"use client";

import { type OwnMindMapView } from "@zoonk/core/mind-maps/own-map-contract";
import { Button } from "@zoonk/ui/components/button";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { LockIcon, PlusIcon } from "lucide-react";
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
import { LearnPageBar } from "../shell/learn-bar";
import { MindMapSlot } from "./mind-map-slot";

function OwnMapRow({ href, map }: { href: string; map: OwnMindMapView }) {
  const t = useExtracted();
  const waiting = map.status === "reading" || map.status === "drawing";

  return (
    <ListRowLink href={href}>
      <ListRowLeading className="py-2">
        <MindMapSlot filled thumbnailUrl={map.image?.thumbnailUrl ?? null}>
          {map.visibility === "private" && <LockIcon className="text-muted-foreground size-4" />}
        </MindMapSlot>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle className="flex items-center gap-1.5">
          <span className="min-w-0 truncate">{map.title ?? map.words ?? t("Your mind map")}</span>
          {map.visibility === "private" && (
            <>
              <LockIcon aria-hidden="true" className="text-muted-foreground size-3.5 shrink-0" />
              <span className="sr-only">{t("Private")}</span>
            </>
          )}
        </ListRowTitle>
        {waiting && (
          <ListRowDescription>
            {t({
              description: "Under a mind map in the learner's list while it's still being made.",
              message: "Being made",
            })}
          </ListRowDescription>
        )}
      </ListRowContent>
    </ListRowLink>
  );
}

/** "New map": the maker's box in a sheet, over the list it adds to. */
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
        className="self-start"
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
    <div className="flex flex-col gap-4">
      <NewMapSheet maker={maker} />
      <ListGroup aria-label={t("Your maps")} as="ul">
        {maps.map((map) => (
          <li key={map.id}>
            <OwnMapRow href={href(map.id)} map={map} />
          </li>
        ))}
      </ListGroup>
    </div>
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
      <DetailHero>
        <DetailHeroText>
          <DetailTitle>{t("Mind maps")}</DetailTitle>
        </DetailHeroText>
      </DetailHero>
      <DetailContent>
        <OwnMindMapsList href={href} maker={maker} maps={maps} />
      </DetailContent>
    </DetailLayout>
  );
}
