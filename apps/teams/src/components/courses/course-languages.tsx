"use client";

import { useLanguageName } from "@/components/given/given-title";
import { useChange } from "@/components/use-change";
import { addLanguageAction } from "@/lib/actions/training-actions";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { LanguageRow, isBeingWritten } from "./language-row";
import { type SeenTraining } from "./seen-training";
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
  const nameOf = useLanguageName();

  return (
    <ListRowButton chevron={false} disabled={busy} onClick={onPick}>
      <ListRowLeading>
        <LanguageFlag className="w-4" language={language} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{nameOf(language)}</ListRowTitle>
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
  const nameOf = useLanguageName();
  const toPrice = useWritingPrice(cost);
  const { change, pending } = useChange();
  const [isAdding, setIsAdding] = useState(false);
  const [first, ...others] = editions;

  if (state !== "ready" || !isOwn || !first) {
    return null;
  }

  const has = new Set(editions.map(({ language }) => language));

  return (
    <>
      <ListGroup>
        <ListRow>
          <ListRowLeading>
            <LanguageFlag className="w-4" language={first.language} />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{nameOf(first.language)}</ListRowTitle>
          </ListRowContent>
        </ListRow>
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
                  price={toPrice(first.lessons.length, { isTranslation: true })}
                />
              ))}
            </ListGroup>
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
