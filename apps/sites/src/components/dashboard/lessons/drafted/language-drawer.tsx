"use client";

import { BRAND_PRICES } from "@zoonk/brand-prices/amounts";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { getLanguageName } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useDraftPrice } from "./draft-price";
import { DraftingProblemLine } from "./drafting-problem";
import { useDrafting } from "./use-drafting";

function LanguageRows({
  languages,
  onPick,
  writing,
}: {
  languages: readonly string[];
  onPick: (language: string) => void;
  /** The one being written now. */
  writing: string | null;
}) {
  const locale = useAppLocale();

  return (
    <ListGroup>
      {languages.map((language) => (
        <ListRowButton
          aria-busy={language === writing || undefined}
          disabled={writing !== null}
          key={language}
          onClick={() => onPick(language)}
        >
          <ListRowContent>
            <ListRowTitle>
              {getLanguageName({ targetLanguage: language, userLanguage: locale })}
            </ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      ))}
    </ListGroup>
  );
}

/** A live lesson as a draft in another of its page's languages, with the same pictures. */
export function LanguageDrawer({
  languages,
  lessonId,
  onClose,
}: {
  languages: readonly string[];
  lessonId: string;
  onClose: () => void;
}) {
  const t = useExtracted();
  const price = useDraftPrice({ cents: BRAND_PRICES.draftInLanguageAi, isFree: false });
  const { ask, state } = useDrafting();
  const [picked, setPicked] = useState<string | null>(null);
  const isWriting = state.phase !== "idle" && state.phase !== "failed";

  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Another language")}</DrawerTitle>
          <DrawerDescription>
            {t({
              description:
                "Before a lesson's words are written in another language. {price} is an estimate, such as “About $0.01”.",
              message: "The words change. What’s inside your pictures stays as it is. {price}",
              values: { price },
            })}
          </DrawerDescription>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-4 pt-2 pb-6">
          <LanguageRows
            languages={languages}
            onPick={(language) => {
              setPicked(language);
              ask({ kind: "language", language, lessonId });
            }}
            writing={isWriting ? picked : null}
          />
          {state.phase === "failed" && (
            <DraftingProblemLine from="language" problem={state.problem} />
          )}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
