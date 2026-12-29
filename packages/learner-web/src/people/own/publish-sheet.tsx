"use client";

import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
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
import { useOutcomeWords, useOwnPage } from "./own-page-context";
import { type PublishOutcome, publishPageAction } from "./publish-actions";
import { BirthFields, NotYet, YEAR_LENGTH } from "./publish-age";
import { showPageAgainAction } from "./show-page-again-action";
import { type RefusedRows, useRefusedRows } from "./use-refused-rows";
import { UsernameStep } from "./username-step";
import { WhatPeopleSee } from "./what-people-see";

function Everything({
  onEdit,
  refused,
  title,
}: {
  onEdit: () => void;
  refused: RefusedRows;
  title: string;
}) {
  return (
    <>
      <SheetHeader>
        <DrawerTitle>{title}</DrawerTitle>
      </SheetHeader>
      <DrawerContent className="flex flex-col gap-6 pt-2">
        <WhatPeopleSee onEdit={onEdit} refused={refused} />
      </DrawerContent>
    </>
  );
}

/** The same over a page that's public already, where each switch counts as it moves. */
export function SeenSheet({ onClose, onEdit }: { onClose: () => void; onEdit: () => void }) {
  const t = useExtracted();
  const refused = useRefusedRows();

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <Everything
          onEdit={onEdit}
          refused={refused}
          title={t({
            description: "Opens, and is over, everything on somebody's own public page.",
            message: "What people see",
          })}
        />
      </DrawerPopup>
    </Drawer>
  );
}

/** Everything people will see, each with its switch, then the year only once. */
function PublishStep({
  onEdit,
  onPublished,
  onTooYoung,
}: {
  onEdit: () => void;
  onPublished: () => void;
  onTooYoung: (adultOn: string) => void;
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const { page, refuse, untilSaved } = useOwnPage();
  const outcomeWords = useOutcomeWords();
  const [isPending, startTransition] = useTransition();
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  // A year they gave on another visit is asked about no more, only its month.
  const [ageNeeded, setAgeNeeded] = useState(page.ageNeeded);
  const refused = useRefusedRows();
  const [problem, setProblem] = useState<string | null>(null);

  const stillPrivate = t({
    description: "Over the button that makes somebody's page public, after a press that failed.",
    message: "Your page is still private. Try again.",
  });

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
      refused.mark(outcome.ids);

      if (outcome.ids.some((id) => id === "line" || id === "contact")) {
        onEdit();
      } else if (outcome.ids.some((id) => id === "name" || id === "username")) {
        setProblem(outcomeWords.refused);
      }
    } else if (outcome.status === "saved") {
      onPublished();
    } else {
      setProblem(outcomeWords[outcome.status] ?? stillPrivate);
    }
  };

  const publish = () => {
    setProblem(null);

    startTransition(async () => {
      // What they hid a moment ago has to be hidden first: one that didn't save is on again.
      const { data: isSaved } = await safeAsync(() => untilNavigation(untilSaved()));

      if (isSaved === LEFT) {
        return;
      }

      if (!isSaved) {
        startTransition(() => setProblem(stillPrivate));
        return;
      }

      const { data } = await safeAsync(() =>
        untilNavigation(
          publishPageAction({
            birthMonth: month ? Number(month) : undefined,
            birthYear: year ? Number(year) : undefined,
            language,
          }),
        ),
      );

      if (data === LEFT) {
        return;
      }

      // An answer lost on its way back may have published it all the same.
      if (!data) {
        await safeAsync(() => showPageAgainAction());
      }

      startTransition(() => settle(data ?? { status: "failed" }));
    });
  };

  return (
    <>
      <Everything
        onEdit={onEdit}
        refused={refused}
        title={t({
          description: "Over everything on somebody's page, before it's public.",
          message: "What people will see",
        })}
      />
      <DrawerFooter
        note={
          <>
            {ageNeeded && (
              <BirthFields
                asksMonth={asksMonth}
                month={month}
                onMonth={setMonth}
                onYear={setYear}
                year={year}
              />
            )}
            {problem && page.state === "private" && <ChangeSaveError>{problem}</ChangeSaveError>}
          </>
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
  onEdit,
  onPublished,
}: {
  onClose: () => void;
  /** Opens the fields of what has no switch here: their line and their contact. */
  onEdit: () => void;
  onPublished: () => void;
}) {
  const { page } = useOwnPage();
  const isSignedUp = Boolean(page.username && page.name.trim());
  // Whoever heard their day already hears it first.
  const [adultOn, setAdultOn] = useState(() => (isAhead(page.adultOn) ? page.adultOn : null));

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup opensOnField={false}>
        {adultOn && <NotYet adultOn={adultOn} onClose={onClose} />}
        {!adultOn && !isSignedUp && <UsernameStep />}
        {!adultOn && isSignedUp && (
          <PublishStep onEdit={onEdit} onPublished={onPublished} onTooYoung={setAdultOn} />
        )}
      </DrawerPopup>
    </Drawer>
  );
}
