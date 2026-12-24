"use client";

import { ACADEMY_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { TAB_BAR_ITEM_CLASS, TabBarIcon, TabBarTitle } from "@zoonk/learn/shell/tab-bar";
import { BusyIcon } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { EllipsisIcon, ExternalLinkIcon, type LucideIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type DashboardPage, isCurrentPage, useYourPageLabel } from "./dashboard-pages";

function MoreRow({
  href,
  icon: Icon,
  label,
  onOpen,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  onOpen: () => void;
}) {
  return (
    <ListRowLink href={href} onClick={onOpen}>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{label}</ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}

function MoreRows({ onOpen, pages }: { onOpen: () => void; pages: DashboardPage[] }) {
  return (
    <ListGroup>
      {pages.map(({ href, icon, label }) => (
        <MoreRow href={href} icon={icon} key={href} label={label} onOpen={onOpen} />
      ))}
      <MoreRow
        href={ACADEMY_PATH}
        icon={ExternalLinkIcon}
        label={useYourPageLabel()}
        onOpen={onOpen}
      />
    </ListGroup>
  );
}

/** The pages a phone's tab bar has no room for. */
export function MoreTab({ pages, pathname }: { pages: DashboardPage[]; pathname: string | null }) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);

  const title = t({
    description:
      "[other-options] The tab for the dashboard pages a phone's tab bar has no room for.",
    message: "More",
  });

  const current = pathname !== null && pages.some((page) => isCurrentPage(pathname, page.href));

  return (
    <>
      <button
        aria-current={current ? "page" : undefined}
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
            <MoreRows onOpen={() => setOpen(false)} pages={pages} />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
