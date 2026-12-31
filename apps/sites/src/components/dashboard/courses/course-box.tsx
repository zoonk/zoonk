"use client";

import { BRAND_PRICES } from "@zoonk/brand-prices/amounts";
import { MAX_COURSE_WORDS } from "@zoonk/core/brands/courses/line-limits";
import { type OwnSource } from "@zoonk/core/brands/draft-asks/list-own-sources";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { COMPANY_BOX_CLASSES, CompanyBoxButton } from "@zoonk/learn/company/problem-box";
import { AttachedChips } from "@zoonk/learn/onboarding/entry/attached-chips";
import { ComposerBox } from "@zoonk/learn/onboarding/entry/goal-box";
import { useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { startTransition, useState } from "react";
import { useDraftPrice } from "../lessons/drafted/draft-price";
import { DraftingProblemLine } from "../lessons/drafted/drafting-problem";
import { DraftingWait } from "../lessons/drafted/drafting-wait";
import { OwnSources } from "../material/own-sources";
import { type MaterialPick, useMaterial } from "../material/use-material";
import { PickMaterial } from "../sources/pick-material";
import { useReadableFiles } from "../sources/use-readable-files";
import { type CourseAudience, CourseBoxMenus } from "./course-box-menus";
import { PickSection } from "./pick-section";
import { useSuggestCourse } from "./use-suggest-course";
import { useWriteCourse } from "./use-write-course";

function MaterialDrawer({
  hasSources,
  onOpenChange,
  onPick,
  picked,
}: {
  hasSources: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (pick: MaterialPick) => void;
  picked: readonly string[];
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={onOpenChange} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Add a file or link")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-8 pt-2 pb-6">
          <PickMaterial onPick={onPick} />
          {hasSources && (
            <OwnSources
              onPick={(source: OwnSource) => onPick({ kind: "source", source })}
              picked={picked}
            />
          )}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/**
 * One box for a course: what people will be able to do, and what the company has about it. For
 * everyone, its lessons are suggested first. The team's own is written at once, as it always was.
 */
export function CourseBox({
  language,
  products,
  startsFor = "team",
}: {
  /** The page's main language, which its courses are made in. */
  language: string;
  /** What a course for everyone can be about. With none, there's only the team's own. */
  products: readonly { id: string; name: string }[];
  startsFor?: CourseAudience;
}) {
  const t = useExtracted();
  const ownLanguage = useAppLocale();
  const [audience, setAudience] = useState(startsFor);
  const [productId, setProductId] = useState(products[0]?.id ?? null);
  const isForTeam = audience === "team" || productId === null;
  // The form resets to these as it sends, so words that don't go stay in the box.
  const [heldWords, setHeldWords] = useState<string>();
  const [picking, setPicking] = useState(false);
  const material = useMaterial({ readsSites: true, use: isForTeam ? "team" : "product" });
  const readFiles = useReadableFiles();
  const { starting, write } = useWriteCourse();
  const price = useDraftPrice({ cents: BRAND_PRICES.suggestLessonsAi, isFree: false });
  const suggesting = useSuggestCourse({ language, productId });
  const { sections, state } = suggesting;
  const isBusy = starting || suggesting.isSending;

  const goal = useGoalFieldAction({
    canSendEmpty: !isForTeam && material.chips.length > 0,
    onSend: (words) => {
      startTransition(() => setHeldWords(words));

      if (words.length > MAX_COURSE_WORDS) {
        showErrorToast(t("Say it in one short line."));
      } else if (isForTeam) {
        write({ language: ownLanguage, words }, async () => (await material.send()) !== null);
      } else if (material.chips.length === 0) {
        setPicking(true);
      } else {
        suggesting.suggest({ send: material.send, words });
      }
    },
  });

  if (sections) {
    return <PickSection onPick={suggesting.pick} price={price} sections={sections} />;
  }

  if (state.phase !== "idle" && state.phase !== "failed") {
    return <DraftingWait names={suggesting.names} state={state} />;
  }

  return (
    <>
      <ComposerBox
        autoFocusOnPointer
        classNames={COMPANY_BOX_CLASSES}
        defaultValue={heldWords}
        example={t({
          description:
            "The empty box's example on a company's New course page, after “People will be able to”. It fits any product.",
          message: "set it up in five minutes…",
        })}
        goal={goal}
        label={t("People will be able to")}
        material={
          material.chips.length > 0 && (
            <AttachedChips items={material.chips} onRemove={isBusy ? undefined : material.remove} />
          )
        }
        onDropFiles={(files) => material.add(readFiles(files))}
        readOnly={isBusy}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          <Button
            aria-haspopup="dialog"
            className="text-muted-foreground"
            disabled={isBusy}
            icon={<PaperclipIcon aria-hidden="true" />}
            onClick={() => setPicking(true)}
            type="button"
            variant="ghost"
          >
            <span className="max-sm:sr-only">{t("Add a file or link")}</span>
          </Button>
          <CourseBoxMenus
            disabled={isBusy}
            isForTeam={isForTeam}
            onAudience={setAudience}
            onProduct={setProductId}
            productId={productId}
            products={products}
          />
        </div>
        <CompanyBoxButton busy={isBusy}>
          {isForTeam
            ? t({ description: "Starts writing a new course.", message: "Write it" })
            : t({
                description:
                  "Has our AI suggest a course's lessons, before any is written. {price} is an estimate, such as “About $0.05”.",
                message: "Suggest the lessons · {price}",
                values: { price },
              })}
        </CompanyBoxButton>
      </ComposerBox>

      {state.phase === "failed" && (
        <DraftingProblemLine from="material" problem={state.problem} said={state.said} />
      )}

      {picking && (
        <MaterialDrawer
          hasSources={!isForTeam}
          onOpenChange={setPicking}
          onPick={(pick) => {
            material.add([pick]);
            setPicking(false);
          }}
          picked={material.sourceIds}
        />
      )}
    </>
  );
}
