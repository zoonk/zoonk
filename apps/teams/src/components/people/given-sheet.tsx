"use client";

import { ActionRow } from "@/components/action-row";
import { ListGroup, ListRowIconLink } from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { BookOpenIcon, CalendarIcon, UndoIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** What can be done about one thing somebody, or a team, has to do. */
export function GivenSheet({
  busy,
  href,
  onClose,
  onDay,
  onTakeBack,
  title,
}: {
  busy: boolean;
  /** The course's own page. */
  href?: string;
  onClose: () => void;
  onDay?: () => void;
  onTakeBack?: () => void;
  title: string;
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2 pb-6">
          <ListGroup>
            {href && (
              <ListRowIconLink
                href={href}
                icon={<BookOpenIcon aria-hidden="true" />}
                title={t({
                  description:
                    "A row on a sheet about a course a team was given: opens the course's page.",
                  message: "Open the course",
                })}
              />
            )}
            {onDay && (
              <ActionRow icon={CalendarIcon} onClick={onDay}>
                {t({
                  description: "Menu item: changes the day something is for.",
                  message: "Change the day",
                })}
              </ActionRow>
            )}
            {onTakeBack && (
              <ActionRow busy={busy} icon={UndoIcon} onClick={onTakeBack}>
                {t({
                  description:
                    "[button] Menu item: people stop having something they were given to do.",
                  message: "Take it back",
                })}
              </ActionRow>
            )}
          </ListGroup>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
