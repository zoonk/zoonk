"use client";

import { useLanguageName } from "@/components/given/given-title";
import { useChange } from "@/components/use-change";
import { approveEditionAction, updateLanguageAction } from "@/lib/actions/training-actions";
import {
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { countToWrite } from "./count-to-write";
import { DraftLessons } from "./draft-lessons";
import { isOnItsWay } from "./is-on-its-way";
import { type SeenEdition } from "./seen-training";
import { TryAgain } from "./try-again";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost, useWritingPrice } from "./writing-price";

export function isBeingWritten({ isGoing, lessons }: SeenEdition): boolean {
  return isGoing || lessons.some((lesson) => isOnItsWay(lesson));
}

type OfLanguage = { company: string; cost: WritingCost; edition: SeenEdition; trainingId: string };

/** One thing at a time is true of a language, and each has its own next step. */
function findStanding(edition: SeenEdition) {
  const { isBehind, isReady, lessons, naming, untold, waitingToWrite } = edition;

  if (isBeingWritten(edition)) {
    return "going";
  }

  if (
    naming === "failed" ||
    waitingToWrite > 0 ||
    lessons.some(({ writing }) => writing === "failed")
  ) {
    return "failed";
  }

  if (untold.length > 0) {
    return "lost";
  }

  if (isBehind) {
    return "behind";
  }

  return isReady ? "ready" : "toRead";
}

function LanguageSteps({
  company,
  cost,
  edition,
  onDone,
  trainingId,
}: OfLanguage & { onDone: () => void }) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const { change, pending } = useChange();
  const { id: editionId, isReady, isWhole, lessons, toWrite } = edition;
  const standing = findStanding(edition);
  const isRead = isWhole && lessons.every((one) => one.isRead || (isReady && !one.isUnsure));
  const update = () => updateLanguageAction(company, { editionId, trainingId });

  if (standing === "failed") {
    return (
      <div className="flex flex-col gap-2">
        <TryAgain ask={update} size="lg" />
        <p className="text-muted-foreground text-center text-xs">
          {toPrice(countToWrite(edition), { isTranslation: true })}
        </p>
      </div>
    );
  }

  // Behind, it's written again. Somebody who read it can say it's right as it is.
  const isBehind = standing === "behind";

  return (
    <>
      {(isBehind || standing === "lost") && (
        <div className="flex flex-col gap-2">
          <Button
            busy={pending}
            onClick={() => change(update, { refusals })}
            size="lg"
            variant={isBehind ? "default" : "outline"}
          >
            {t({
              description:
                "A button. Writes a course's other language again after the course changed.",
              message: "Update it",
            })}
          </Button>
          {toWrite > 0 && (
            <p className="text-muted-foreground text-center text-xs">
              {toPrice(toWrite, { isTranslation: true })}
            </p>
          )}
        </div>
      )}
      {(standing === "lost" || standing === "toRead" || (isBehind && isRead)) && (
        <Button
          busy={pending}
          disabled={!isRead}
          onClick={() =>
            change(() => approveEditionAction(company, { editionId, trainingId }), {
              onReady: onDone,
              refusals,
            })
          }
          size="lg"
          variant={isBehind ? "outline" : "default"}
        >
          {t({
            description: "Says yes to a course somebody read whole, so it can be given to people.",
            message: "It’s ready",
          })}
        </Button>
      )}
    </>
  );
}

function useStandingWords(): (edition: SeenEdition) => string | null {
  const t = useExtracted();

  return function toWords(edition) {
    const { untold } = edition;
    const standing = findStanding(edition);

    if (standing === "going") {
      return t("Getting ready…");
    }

    if (standing === "failed") {
      return t("Couldn’t be written");
    }

    if (standing === "lost") {
      return t({
        description:
          "Beside a course's other language: it left out some rules the first one teaches.",
        message: "{count, plural, one {# rule got lost} other {# rules got lost}}",
        values: { count: untold.length },
      });
    }

    if (standing === "behind") {
      return t({ description: "The first language changed since.", message: "Out of date" });
    }

    return standing === "toRead" ? t("To read") : null;
  };
}

export function LanguageRow(shown: OfLanguage) {
  const t = useExtracted();
  const nameOf = useLanguageName();
  const toWords = useStandingWords();
  const [isOpen, setIsOpen] = useState(false);
  const { company, edition, trainingId } = shown;
  const { language, lessons, untold } = edition;
  const name = nameOf(language);
  const standing = findStanding(edition);
  const words = toWords(edition);

  return (
    <>
      <ListRowButton onClick={() => setIsOpen(true)}>
        <ListRowLeading>
          {standing === "going" ? (
            <Spinner aria-hidden="true" />
          ) : (
            <LanguageFlag className="w-4" language={language} />
          )}
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle>{name}</ListRowTitle>
        </ListRowContent>
        {words && <ListRowTrailing>{words}</ListRowTrailing>}
      </ListRowButton>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{name}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-6 pt-2 pb-6">
            {untold.length > 0 && (
              <ul className="flex flex-col gap-2">
                {untold.map((rule) => (
                  <li className="border-warning border-s-2 ps-3 text-sm" key={rule}>
                    {rule}
                  </li>
                ))}
              </ul>
            )}
            {standing === "going" && (
              <p className="flex items-center gap-3 font-medium" role="status">
                <Spinner aria-hidden="true" />
                {t("Getting ready…")}
              </p>
            )}
            {standing === "failed" && lessons.length === 0 && (
              <p>{t("This couldn’t be written.")}</p>
            )}
            <DraftLessons company={company} edition={edition} trainingId={trainingId} />
            <LanguageSteps {...shown} onDone={() => setIsOpen(false)} />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
