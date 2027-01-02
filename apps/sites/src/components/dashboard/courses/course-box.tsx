"use client";

import { BRAND_PRICES } from "@zoonk/company-prices/brand-amounts";
import { MAX_COURSE_WORDS } from "@zoonk/core/brands/courses/line-limits";
import { type OwnSource } from "@zoonk/core/brands/draft-asks/list-own-sources";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useReadableFiles } from "@zoonk/learn/_components/use-readable-files";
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
import { isApplyAddress, toWebAddress } from "../jobs/web-address";
import { useDraftPrice } from "../lessons/drafted/draft-price";
import { DraftingProblemLine } from "../lessons/drafted/drafting-problem";
import { DraftingWait } from "../lessons/drafted/drafting-wait";
import { OwnSources } from "../material/own-sources";
import { type MaterialPick, useMaterial } from "../material/use-material";
import { PickMaterial } from "../sources/pick-material";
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

/** It asks for what a course is written from first, and then what people will be able to do. */
function useBoxWords({ asksForMaterial }: { asksForMaterial: boolean }) {
  const t = useExtracted();

  return asksForMaterial
    ? {
        example: t({
          description:
            "The empty box's example on a company's New course page, after “Start from”. Its lessons are written from what that address says.",
          message: "a link to your docs or help pages…",
        }),
        label: t({
          description:
            "Starts the sentence a company finishes with a link to its docs, on its New course page.",
          message: "Start from",
        }),
        more: t("Add a file"),
      }
    : {
        example: t({
          description:
            "The empty box's example on a company's New course page, after “People will be able to”. It fits any product.",
          message: "set it up in five minutes…",
        }),
        label: t("People will be able to"),
        more: t({
          description:
            "Beside the links and files a company's course will be written from: adds another.",
          message: "Add more",
        }),
      };
}

const readLink = (words: string): MaterialPick | null =>
  isApplyAddress(words) ? { kind: "address", url: toWebAddress(words) } : null;

/**
 * One box for a course. For everyone it starts from what the company has, since our AI writes only
 * that, and then asks what people will be able to do, which can stay empty: its lessons are
 * suggested first. The team's own is written at once, from its words alone.
 */
export function CourseBox({
  audience,
  language,
  onAudience,
  products,
}: {
  audience: CourseAudience;
  language: string;
  onAudience: (audience: CourseAudience) => void;
  products: readonly { id: string; name: string }[];
}) {
  const t = useExtracted();
  const ownLanguage = useAppLocale();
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
  const words = useBoxWords({ asksForMaterial: !isForTeam && material.chips.length === 0 });

  const goal = useGoalFieldAction({
    canSendEmpty: !isForTeam && material.chips.length > 0,
    onSend: (written) => {
      const link = isForTeam ? null : readLink(written);
      startTransition(() => setHeldWords(link ? "" : written));

      if (link) {
        suggesting.suggest({ send: () => material.send([link]), words: "" });
      } else if (written.length > MAX_COURSE_WORDS) {
        showErrorToast(t("Say it in one short line."));
      } else if (isForTeam) {
        write(
          { language: ownLanguage, words: written },
          async () => (await material.send()) !== null,
        );
      } else if (material.chips.length === 0) {
        setPicking(true);
      } else {
        suggesting.suggest({ send: material.send, words: written });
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
        example={words.example}
        goal={goal}
        label={words.label}
        material={
          material.chips.length > 0 && (
            <AttachedChips items={material.chips} onRemove={isBusy ? undefined : material.remove} />
          )
        }
        onDropFiles={(files) =>
          material.add(readFiles(files).map((file) => ({ file, kind: "file" })))
        }
        onPaste={({ text }) => {
          const link = isForTeam ? null : readLink(text);
          material.add(link ? [link] : []);
          return link !== null;
        }}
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
            {isForTeam ? (
              <span className="max-sm:sr-only">{t("Add a file or link")}</span>
            ) : (
              words.more
            )}
          </Button>
          <CourseBoxMenus
            disabled={isBusy}
            isForTeam={isForTeam}
            onAudience={onAudience}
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
