"use client";

import { useChange } from "@/components/use-change";
import { addLanguageAction } from "@/lib/actions/training-actions";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type SeenTraining } from "./course-draft";
import { LanguageRow, isBeingWritten } from "./language-row";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost, useWritingPrice } from "./writing-price";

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
        <LanguageFlag className="w-4" language={language} />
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
