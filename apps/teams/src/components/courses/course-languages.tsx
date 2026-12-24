"use client";

import { useChange } from "@/components/use-change";
import {
  addLanguageAction,
  approveEditionAction,
  updateLanguageAction,
} from "@/lib/actions/training-actions";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { Spinner } from "@zoonk/ui/components/spinner";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DraftLessons, type SeenEdition, type SeenTraining } from "./course-draft";
import { isOnItsWay } from "./is-on-its-way";
import { TryAgain } from "./try-again";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost, useWritingPrice } from "./writing-price";

function isBeingWritten({ isGoing, lessons }: SeenEdition): boolean {
  return isGoing || lessons.some((lesson) => isOnItsWay(lesson));
}

type OfLanguage = { company: string; cost: WritingCost; edition: SeenEdition; trainingId: string };

/** One thing at a time is true of a language, and each has its own next step. */
function findStanding(edition: SeenEdition) {
  const { isBehind, isReady, lessons, naming } = edition;

  if (isBeingWritten(edition)) {
    return "going";
  }

  if (naming === "failed" || lessons.some(({ writing }) => writing === "failed")) {
    return "failed";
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
  const { id: editionId, isReady, lessons } = edition;
  const standing = findStanding(edition);
  const update = () => updateLanguageAction(company, { editionId, trainingId });

  if (standing === "failed") {
    return <TryAgain ask={update} size="lg" />;
  }

  return (
    <>
      {standing === "behind" && (
        <div className="flex flex-col gap-2">
          <Button
            busy={pending}
            onClick={() => change(update, { refusals })}
            size="lg"
            variant="outline"
          >
            {t({
              description:
                "A button. Writes a course's other language again after the course changed.",
              message: "Update it",
            })}
          </Button>
          <p className="text-muted-foreground text-center text-xs">{toPrice()}</p>
        </div>
      )}
      {standing !== "going" && !isReady && (
        <Button
          busy={pending}
          disabled={lessons.some(({ isRead }) => !isRead)}
          onClick={() =>
            change(() => approveEditionAction(company, { editionId, trainingId }), {
              onReady: onDone,
              refusals,
            })
          }
          size="lg"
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

    if (untold.length > 0) {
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

function LanguageRow(shown: OfLanguage) {
  const t = useExtracted();
  const locale = useAppLocale();
  const toWords = useStandingWords();
  const [isOpen, setIsOpen] = useState(false);
  const { company, edition, trainingId } = shown;
  const { language, lessons, untold } = edition;
  const name = new Intl.DisplayNames(locale, { type: "language" }).of(language) ?? language;
  const standing = findStanding(edition);
  const words = toWords(edition);

  return (
    <>
      <ListRowButton onClick={() => setIsOpen(true)}>
        <ListRowLeading>
          {standing === "going" ? (
            <Spinner aria-hidden="true" />
          ) : (
            <LanguageFlag className="w-5" language={language} />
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
            {standing === "failed" && lessons.length === 0 && (
              <p>{t("This couldn’t be written. Nothing was charged.")}</p>
            )}
            <DraftLessons company={company} edition={edition} trainingId={trainingId} />
            <LanguageSteps {...shown} onDone={() => setIsOpen(false)} />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}

function NewLanguage({
  busy,
  language,
  onPick,
  price,
}: {
  busy: boolean;
  language: string;
  onPick: () => void;
  price: string;
}) {
  const locale = useAppLocale();

  return (
    <ListRowButton chevron={false} disabled={busy} onClick={onPick}>
      <ListRowLeading>
        <LanguageFlag className="w-5" language={language} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>
          {new Intl.DisplayNames(locale, { type: "language" }).of(language)}
        </ListRowTitle>
        <ListRowDescription>{price}</ListRowDescription>
      </ListRowContent>
    </ListRowButton>
  );
}

/** People get the one they read, once it says every rule the first one says. */
export function CourseLanguages({
  company,
  cost,
  training: { editions, id: trainingId, isOwn, state },
}: {
  company: string;
  cost: WritingCost;
  training: SeenTraining;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const { change, pending } = useChange();
  const [isAdding, setIsAdding] = useState(false);
  const [first, ...others] = editions;

  if (state !== "ready" || !isOwn || !first) {
    return null;
  }

  const has = new Set(editions.map(({ language }) => language));

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "[language-list] Title over the languages a course is in.",
          id: "languageList",
          message: "Languages",
        })}
      </PageSectionTitle>
      <ListGroup>
        {others.map((edition) => (
          <LanguageRow
            company={company}
            cost={cost}
            edition={edition}
            key={edition.id}
            trainingId={trainingId}
          />
        ))}
        <ListRowButton onClick={() => setIsAdding(true)}>
          <ListRowLeading>
            <PlusIcon aria-hidden="true" className="text-muted-foreground size-4" />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{t("Another language")}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      </ListGroup>
      {others.some((edition) => isBeingWritten(edition)) && (
        <RefreshUntilReady again={t("Check again")} />
      )}
      <Drawer onOpenChange={setIsAdding} open={isAdding}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{t("Another language")}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pt-2 pb-6">
            <ListGroup>
              {SUPPORTED_LOCALES.filter((language) => !has.has(language)).map((language) => (
                <NewLanguage
                  busy={pending}
                  key={language}
                  language={language}
                  onPick={() =>
                    change(
                      () =>
                        addLanguageAction(company, {
                          language,
                          requestId: crypto.randomUUID(),
                          trainingId,
                        }),
                      { onReady: () => setIsAdding(false), refusals },
                    )
                  }
                  price={toPrice(first.lessons.length)}
                />
              ))}
            </ListGroup>
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </PageSection>
  );
}
