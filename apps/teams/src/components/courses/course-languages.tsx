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
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost, useWritingPrice } from "./writing-price";

function isBeingWritten({ lessons, naming }: SeenEdition): boolean {
  return (
    naming === "going" ||
    lessons.some(({ writing }) => writing === "writing" || writing === "notStarted")
  );
}

/** One of its other languages: on its way, there, behind the first one, or waiting for somebody who reads it. */
function LanguageRow({
  company,
  cost,
  edition,
  trainingId,
}: {
  company: string;
  cost: WritingCost;
  edition: SeenEdition;
  trainingId: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);
  const { id: editionId, isBehind, isReady, language, lessons, untold } = edition;
  const isGoing = isBeingWritten(edition);
  const name = new Intl.DisplayNames(locale, { type: "language" }).of(language) ?? language;
  const waitsForReading = !isGoing && !isReady;
  const isUnread = lessons.some(({ isRead }) => !isRead);

  const state =
    (isGoing && t("Getting ready…")) ||
    (untold.length > 0 &&
      t({
        description:
          "Beside a course's other language: it left out some rules the first one teaches.",
        message: "{count, plural, one {# rule got lost} other {# rules got lost}}",
        values: { count: untold.length },
      })) ||
    (isBehind && t({ description: "The first language changed since.", message: "Out of date" })) ||
    (waitsForReading && t("To read")) ||
    null;

  return (
    <>
      <ListRowButton onClick={() => setIsOpen(true)}>
        <ListRowLeading>
          {isGoing ? (
            <Spinner aria-hidden="true" />
          ) : (
            <LanguageFlag className="w-5" language={language} />
          )}
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle>{name}</ListRowTitle>
        </ListRowContent>
        {state && <ListRowTrailing>{state}</ListRowTrailing>}
      </ListRowButton>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{name}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-6 pt-2 pb-6">
            {untold.length > 0 && (
              <ul className="flex flex-col gap-2">
                {untold.map((words) => (
                  <li className="border-warning border-s-2 ps-3 text-sm" key={words}>
                    {words}
                  </li>
                ))}
              </ul>
            )}
            <DraftLessons company={company} edition={edition} trainingId={trainingId} />
            {isBehind && !isGoing && (
              <div className="flex flex-col gap-2">
                <Button
                  busy={pending}
                  onClick={() =>
                    change(() => updateLanguageAction(company, { editionId, trainingId }), {
                      refusals,
                    })
                  }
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
            {waitsForReading && (
              <Button
                busy={pending}
                disabled={isUnread}
                onClick={() =>
                  change(() => approveEditionAction(company, { editionId, trainingId }), {
                    onReady: () => setIsOpen(false),
                    refusals,
                  })
                }
                size="lg"
              >
                {t({
                  description:
                    "Says yes to a course somebody read whole, so it can be given to people.",
                  message: "It’s ready",
                })}
              </Button>
            )}
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}

/** One it isn't in yet, with what writing it costs. */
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

/** The course's other languages. People get the one they read, once it says every rule the first one says. */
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
