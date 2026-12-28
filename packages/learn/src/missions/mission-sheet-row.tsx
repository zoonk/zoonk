"use client";

import { Drawer, DrawerPopup, DrawerTrigger } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import {
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { useCountOf } from "../_utils/count-of";
import { MissionsRing } from "../buddies/missions-ring";

/** A mission of a few steps: whose it is inside its ring, the next step by name, and its sheet. */
export function MissionSheetRow({
  art,
  children,
  done,
  next,
  title,
  total,
}: {
  art: React.ReactNode;
  children: React.ReactNode;
  done: number;
  next: string | null;
  title: string;
  total: number;
}) {
  const t = useExtracted();
  const countOf = useCountOf();

  return (
    <Drawer>
      <DrawerTrigger render={<ListRowButton />}>
        <ListRowLeading>
          <MissionsRing className="size-9 shrink-0" missions={{ done, total }} moment={false}>
            {art}
          </MissionsRing>
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle className="text-base">{title}</ListRowTitle>
            {next && (
              <ListRowDescription className="text-sm">
                {t("Next: {step}", { step: next })}
              </ListRowDescription>
            )}
          </ListRowContent>
          <ListRowTrailing className="font-mono tabular-nums">
            {countOf(done, total)}
          </ListRowTrailing>
        </ListRowBody>
      </DrawerTrigger>

      <DrawerPopup>{children}</DrawerPopup>
    </Drawer>
  );
}
