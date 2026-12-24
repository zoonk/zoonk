"use client";

import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { ScaleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

function TextRows({ texts }: Pick<LawCard, "texts">) {
  return (
    <ListGroup>
      {texts.map(({ id, name, url }) => (
        <a
          className={LIST_ROW_INTERACTIVE_CLASS}
          href={url}
          key={id}
          rel="noreferrer"
          target="_blank"
        >
          <ListRowContent>
            <ListRowTitle>{name}</ListRowTitle>
          </ListRowContent>
          <RowChevron />
        </a>
      ))}
    </ListGroup>
  );
}

/** The official pages behind a law's card as one row, with the day we read the last of them. It opens the list. */
export function OfficialPages({ card: { texts } }: { card: LawCard }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [isOpen, setIsOpen] = useState(false);
  const day = texts.map(({ readOn }) => readOn).toSorted()[0] ?? "";

  const title = t({
    description:
      "Row that opens the official pages, on government sites, that a law's card is from.",
    message: "{count, plural, one {# official page} other {# official pages}}",
    values: { count: texts.length },
  });

  return (
    <>
      <ListGroup>
        <ListRowButton onClick={() => setIsOpen(true)}>
          <ListRowIcon>
            <ScaleIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{title}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className="font-sans">
            {t({
              description: "Beside a law's official pages: the day Zoonk read them.",
              message: "We read them {day}",
              values: { day: formatIsoDate({ isoDate: day, locale, today: day }) },
            })}
          </ListRowTrailing>
        </ListRowButton>
      </ListGroup>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pt-2 pb-6">
            <TextRows texts={texts} />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
