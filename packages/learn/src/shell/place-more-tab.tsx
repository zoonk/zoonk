"use client";

import { BusyIcon } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { type FramePlace, type PlaceLink, isCurrentPlace } from "./places";
import { TAB_BAR_ITEM_CLASS, TabBarIcon, TabBarTitle } from "./tab-bar";

function MoreRows({ onOpen, rows }: { onOpen: () => void; rows: readonly PlaceLink[] }) {
  return (
    <ListGroup>
      {rows.map(({ href, icon: Icon, label }) => (
        <ListRowLink href={href} key={href} onClick={onOpen}>
          <ListRowIcon>
            <Icon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{label}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}

/** What a phone's tab bar has no room for. */
export function PlaceMoreTab({
  links,
  pathname,
  places,
}: {
  links: readonly PlaceLink[];
  pathname: string | null;
  places: readonly FramePlace[];
}) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);

  const title = t({
    description:
      "[more-tab] The last tab of a phone's tab bar, for the pages it has no room for. One short word.",
    id: "moreTab",
    message: "More",
  });

  return (
    <>
      <button
        aria-current={places.some((place) => isCurrentPlace(pathname, place)) ? "page" : undefined}
        aria-haspopup="dialog"
        className={TAB_BAR_ITEM_CLASS}
        onClick={() => setOpen(true)}
        type="button"
      >
        <TabBarIcon>
          <BusyIcon>
            <EllipsisIcon aria-hidden="true" className="size-5" />
          </BusyIcon>
        </TabBarIcon>
        <TabBarTitle>{title}</TabBarTitle>
      </button>

      <Drawer onOpenChange={setOpen} open={open}>
        <DrawerPopup>
          <DrawerHeader closeLabel={t("Close")}>
            <DrawerTitle>{title}</DrawerTitle>
          </DrawerHeader>
          <DrawerContent>
            <MoreRows onOpen={() => setOpen(false)} rows={[...places, ...links]} />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
