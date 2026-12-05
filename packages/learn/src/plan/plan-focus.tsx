"use client";

import { type FocusTestSummary } from "@zoonk/core/learner/placement/focus-test-contract";
import { Button } from "@zoonk/ui/components/button";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { CrosshairIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { createContext, use, useId, useState } from "react";
import { EnterButton } from "../_components/enter-button";
import { SheetHeader } from "../_components/sheet-header";
import { FactSegments } from "../_components/task-meta";
import { TIME_ANSWER_BUTTON_CLASS } from "../_components/time-answer";
import { useFormatDuration } from "../_utils/time-format";
import { useFocusTestRowFacts } from "../focus-test/use-focus-test-texts";
import { LearnLink } from "../learn-link";
import { CHOICE_CARD_PICKED_CLASS } from "../onboarding/choice-styles";
import { PlanBases } from "./plan-bases";
import { PlanChangeApplied } from "./plan-change-applied";
import { type PlanChangeOutcome, usePlanScreen } from "./plan-context";
import { usePlanChange } from "./use-plan-change";

const CARD_ROW_CLASS =
  "border-border bg-card hover:bg-muted/60 flex min-h-14 items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors motion-reduce:transition-none";

const AREA_ROW_CLASS = cn(
  CARD_ROW_CLASS,
  "has-focus-visible:ring-ring/50 cursor-pointer has-focus-visible:ring-[3px] has-data-disabled:pointer-events-none has-data-disabled:opacity-50",
  CHOICE_CARD_PICKED_CLASS,
);

type PlanArea = ReturnType<typeof usePlanScreen>["plan"]["areas"][number];

function listFocusChoices(areas: readonly PlanArea[]): (PlanArea & { parts: string[] })[] {
  const kept = areas.filter((area) => !area.skipped);

  return kept
    .filter((area) => !area.partOf)
    .map((area) => ({
      ...area,
      parts: kept.filter((part) => part.partOf === area.name).map((part) => part.name),
    }));
}

export function useCanChooseFocus(): boolean {
  const { plan } = usePlanScreen();
  const areas = listFocusChoices(plan.areas);
  return Boolean(plan.feasibility?.deadline && !plan.feasibility.fits && areas.length > 1);
}

function sameAreas(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((area) => b.includes(area));
}

function FocusTestLink({ focusTest, href }: { focusTest: FocusTestSummary; href: string }) {
  const t = useExtracted();
  const rowFacts = useFocusTestRowFacts();

  return (
    <LearnLink
      className={cn(
        CARD_ROW_CLASS,
        "focus-visible:ring-ring/50 shrink-0 outline-none focus-visible:ring-[3px]",
      )}
      href={href}
    >
      <CrosshairIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-base font-medium">{t("Focus test")}</span>
        <span className="text-muted-foreground text-sm">
          <FactSegments facts={rowFacts(focusTest)} />
        </span>
      </span>
      <RowChevron />
    </LearnLink>
  );
}

function AreaChoice({
  checked,
  disabled,
  name,
  onCheckedChange,
  part,
  parts,
}: {
  checked: boolean;
  disabled: boolean;
  name: string;
  onCheckedChange: (checked: boolean) => void;
  part: string | null;
  parts: readonly string[];
}) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <label className={AREA_ROW_CLASS}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-base font-medium">{name}</span>
        {parts.length > 0 && (
          <span className="text-muted-foreground text-sm">
            {t("Includes {parts}", { parts: format.list(parts, { type: "conjunction" }) })}
          </span>
        )}
        {part && checked && (
          <span className="text-muted-foreground text-sm">{t("Only {part}", { part })}</span>
        )}
      </span>
      <Checkbox
        checked={checked}
        className="size-5"
        disabled={disabled}
        onCheckedChange={onCheckedChange}
      />
    </label>
  );
}

function UnchangedFocusText({
  areas,
  unchanged,
}: {
  areas: string;
  unchanged: Extract<PlanChangeOutcome, { status: "unchanged" }>;
}) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  if (unchanged.reason === "alreadyIn") {
    return t("Nothing changed. All {areas} lessons are already in your plan.", { areas });
  }

  return unchanged.minutes === null
    ? t("Nothing changed. To fit more of {areas}, study longer each day.", { areas })
    : t("Nothing changed. To fit more of {areas}, study {time} a day.", {
        areas,
        time: formatDuration(unchanged.minutes),
      });
}

function FocusChoices({ onSaved }: { onSaved: () => void }) {
  const t = useExtracted();
  const formId = useId();
  const format = useFormatter();
  const { focusTestHref, plan } = usePlanScreen();
  const testHref = plan.focusTest ? focusTestHref : undefined;
  const { change, isPending } = usePlanChange();
  const areas = listFocusChoices(plan.areas);
  const current = areas.filter((area) => area.focused).map((area) => area.name);
  const [chosen, setChosen] = useState<string[]>(current);
  const [outcome, setOutcome] = useState<PlanChangeOutcome | null>(null);

  const save = () =>
    change([{ areas: chosen, kind: "focusAreas" }], (saved) => {
      // A plan not built yet keeps the focus for when it is: there's no change to show.
      if (saved?.status === "applied" && !saved.change) {
        onSaved();
        return;
      }

      setOutcome(saved);
    });

  if (outcome?.status === "applied" && outcome.change) {
    return <PlanChangeApplied change={outcome.change} icon={CrosshairIcon} onDone={onSaved} />;
  }

  const unchanged = outcome?.status === "unchanged" ? outcome : null;
  const names = format.list(chosen, { type: "conjunction" });

  return (
    <>
      <DrawerContent className="flex flex-col gap-5 pt-2">
        {unchanged && chosen.length > 0 && (
          <p className="bg-muted/60 rounded-xl p-4 text-sm" role="status">
            <UnchangedFocusText areas={names} unchanged={unchanged} />
          </p>
        )}
        {plan.focusTest && testHref && <FocusTestLink focusTest={plan.focusTest} href={testHref} />}
        <form
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <fieldset className="flex flex-col gap-2">
            <legend
              className={testHref ? "text-muted-foreground pb-1 text-sm font-medium" : "sr-only"}
            >
              {testHref
                ? t({
                    description: "Use a gender-neutral invitation to pick exam subjects manually.",
                    id: "chooseFocusSubjectsManually",
                    message: "Or choose them yourself",
                  })
                : t("Subjects to focus on")}
            </legend>
            {areas.map((area) => (
              <AreaChoice
                checked={chosen.includes(area.name)}
                disabled={isPending}
                key={area.name}
                name={area.name}
                onCheckedChange={(checked) => {
                  setOutcome(null);

                  setChosen(
                    checked ? [...chosen, area.name] : chosen.filter((name) => name !== area.name),
                  );
                }}
                part={area.focusPart}
                parts={area.parts}
              />
            ))}
          </fieldset>
        </form>
        <PlanBases />
      </DrawerContent>

      <DrawerFooter>
        <EnterButton
          busy={isPending}
          disabled={sameAreas(chosen, current) || unchanged !== null}
          form={formId}
          size="lg"
          type="submit"
        >
          {chosen.length === 0 && current.length > 0 ? t("Remove focus") : t("Save")}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}

const ChooseFocusContext = createContext<(() => void) | null>(null);

/**
 * Held by the plan screen, so the sheet stays on what the choice did (with Undo) after what opened
 * it leaves.
 */
export function ChooseFocusHost({ children }: { children: React.ReactNode }) {
  const t = useExtracted();
  const { openFocus = false } = usePlanScreen();
  const [opened, setOpened] = useState<boolean | null>(null);
  const open = opened ?? openFocus;

  return (
    <ChooseFocusContext value={() => setOpened(true)}>
      {children}

      <Drawer onOpenChange={setOpened} open={open}>
        <DrawerPopup>
          <SheetHeader>
            <div className="flex flex-col gap-1">
              <DrawerTitle>{t("Where to focus")}</DrawerTitle>
              <DrawerDescription>
                {t("The subjects you pick get more of your time.")}
              </DrawerDescription>
            </div>
          </SheetHeader>

          {open && <FocusChoices onSaved={() => setOpened(false)} />}
        </DrawerPopup>
      </Drawer>
    </ChooseFocusContext>
  );
}

export function useChooseFocus(): () => void {
  const open = use(ChooseFocusContext);

  if (!open) {
    throw new Error("ChooseFocus must be used within ChooseFocusHost");
  }

  return open;
}

export function ChooseFocus() {
  const t = useExtracted();
  const open = useChooseFocus();

  return (
    <Button
      aria-haspopup="dialog"
      className={TIME_ANSWER_BUTTON_CLASS}
      icon={<CrosshairIcon aria-hidden="true" />}
      onClick={open}
      size="sm"
      type="button"
      variant="outline"
    >
      {t("Choose where to focus")}
    </Button>
  );
}
