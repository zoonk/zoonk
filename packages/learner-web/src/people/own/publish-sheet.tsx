"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { useOwnPage, useShowOutcome } from "./own-page-context";
import { type PublishOutcome, publishPageAction } from "./publish-actions";
import { BirthFields, NotYet, YEAR_LENGTH } from "./publish-age";
import { UsernameStep } from "./username-step";
import { WhatPeopleSee } from "./what-people-see";

/** Everything people will see, each with its switch, then the year only once. */
function PublishStep({
  onFix,
  onPublished,
  onTooYoung,
}: {
  onFix: () => void;
  onPublished: () => void;
  onTooYoung: (adultOn: string) => void;
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const { page, refuse } = useOwnPage();
  const showOutcome = useShowOutcome();
  const [isPending, startTransition] = useTransition();
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  // A year they gave on another visit is asked about no more, only its month.
  const [ageNeeded, setAgeNeeded] = useState(page.ageNeeded);
  const [refusedIds, setRefusedIds] = useState<readonly string[]>([]);

  const asksMonth = ageNeeded === "birthMonth";
  const isAnswered = !ageNeeded || (asksMonth ? Boolean(month) : year.length === YEAR_LENGTH);

  const settle = (outcome: PublishOutcome) => {
    if (outcome.status === "tooYoung") {
      onTooYoung(outcome.adultOn);
    } else if (outcome.status === "incomplete") {
      if (outcome.needs !== "username") {
        setAgeNeeded(outcome.needs);
      }
    } else if (outcome.status === "refused") {
      refuse(outcome.texts);
      setRefusedIds(outcome.ids);

      if (outcome.ids.some((id) => id === "line" || id === "contact")) {
        onFix();
      } else if (outcome.ids.some((id) => id === "name" || id === "username")) {
        showOutcome(outcome);
      }
    } else {
      showOutcome(outcome);

      if (outcome.status === "saved") {
        onPublished();
      }
    }
  };

  const publish = () =>
    startTransition(async () => {
      const { data } = await safeAsync(() =>
        untilNavigation(
          publishPageAction({
            birthMonth: month ? Number(month) : undefined,
            birthYear: year ? Number(year) : undefined,
            language,
          }),
        ),
      );

      if (data !== LEFT) {
        startTransition(() => settle(data ?? { status: "failed" }));
      }
    });

  return (
    <>
      <SheetHeader>
        <DrawerTitle>
          {t({
            description: "Over everything on somebody's page, before it's public.",
            message: "What people will see",
          })}
        </DrawerTitle>
      </SheetHeader>
      <DrawerContent className="flex flex-col gap-6 pt-2">
        <WhatPeopleSee refusedIds={refusedIds} />
      </DrawerContent>
      <DrawerFooter
        note={
          ageNeeded && (
            <BirthFields
              asksMonth={asksMonth}
              month={month}
              onMonth={setMonth}
              onYear={setYear}
              year={year}
            />
          )
        }
      >
        <Button busy={isPending} disabled={!isAnswered} onClick={publish} size="lg">
          {t({ description: "Makes somebody's own page public. A button.", message: "Publish" })}
        </Button>
      </DrawerFooter>
    </>
  );
}

function isAhead(isoDate: string | null): boolean {
  return isoDate !== null && Date.parse(isoDate) > Date.now();
}

/** What's between a page and its public: an address, a look at all of it, and an age. */
export function PublishSheet({
  onClose,
  onFix,
  onPublished,
}: {
  onClose: () => void;
  /** Their line or their contact can't be public: neither has a row here, so it opens their fields. */
  onFix: () => void;
  onPublished: () => void;
}) {
  const { page } = useOwnPage();
  // Whoever heard their day already hears it first.
  const [adultOn, setAdultOn] = useState(() => (isAhead(page.adultOn) ? page.adultOn : null));

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup initialFocus={false}>
        {adultOn && <NotYet adultOn={adultOn} onClose={onClose} />}
        {!adultOn && !page.username && <UsernameStep />}
        {!adultOn && page.username && (
          <PublishStep onFix={onFix} onPublished={onPublished} onTooYoung={setAdultOn} />
        )}
      </DrawerPopup>
    </Drawer>
  );
}
