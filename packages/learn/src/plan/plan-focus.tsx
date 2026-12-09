"use client";

import { type FocusTestSummary } from "@zoonk/core/learner/placement/focus-test-contract";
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
import { CrosshairIcon, TargetIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useId, useState } from "react";
import { EnterButton } from "../_components/enter-button";
import {
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { SheetHeader } from "../_components/sheet-header";
import { FactSegments } from "../_components/task-meta";
import { useFocusTestRowFacts } from "../focus-test/use-focus-test-texts";
import { LearnLink } from "../learn-link";
import { CHOICE_CARD_PICKED_CLASS } from "../onboarding/choice-styles";
import { useSharedState } from "./layout-shared";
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

function FocusChoices({ onSaved }: { onSaved: () => void }) {
  const t = useExtracted();
  const format = useFormatter();
  const formId = useId();
  const { focusTestHref, plan } = usePlanScreen();
  const testHref = plan.focusTest ? focusTestHref : undefined;
  const { change, isPending } = usePlanChange();
  const areas = listFocusChoices(plan.areas);
  const current = areas.filter((area) => area.focused).map((area) => area.name);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [outcome, setOutcome] = useState<PlanChangeOutcome | "refused" | null>(null);
  const chosen = picked ?? current;

  const save = () =>
    change(
      [{ areas: chosen, kind: "focusAreas" }],
      (saved) => {
        if ((saved?.status === "applied" && saved.change) || saved?.status === "unchanged") {
          setOutcome(saved);
        } else if (saved) {
          onSaved();
        }
      },
      {
        onRefused: () => {
          setPicked(null);
          setOutcome("refused");
        },
      },
    );

  if (outcome !== "refused" && outcome?.status === "applied" && outcome.change) {
    return <PlanChangeApplied change={outcome.change} icon={CrosshairIcon} onDone={onSaved} />;
  }

  const unchanged = outcome !== "refused" && outcome?.status === "unchanged";

  return (
    <>
      <DrawerContent className="flex flex-col gap-5 pt-2">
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

                  setPicked(
                    checked ? [...chosen, area.name] : chosen.filter((name) => name !== area.name),
                  );
                }}
                part={area.focusPart}
                parts={area.parts}
              />
            ))}
          </fieldset>
        </form>
      </DrawerContent>

      <DrawerFooter
        note={
          <>
            {unchanged && chosen.length > 0 && (
              <p className="bg-muted/60 rounded-xl p-4 text-sm" role="status">
                {t("Nothing changed. Your plan already puts {areas} as early as it can.", {
                  areas: format.list(chosen, { type: "conjunction" }),
                })}
              </p>
            )}
            {outcome === "refused" && (
              <p className="bg-muted/60 rounded-xl p-4 text-sm" role="status">
                {t({
                  description:
                    "Above Save in “Where to focus”, after the learner pressed it: their plan changed while the sheet was open (on another device, or its subjects were renamed), so nothing was saved and the list now shows what the plan holds.",
                  message:
                    "Your plan changed while this was open, so nothing was saved. Here it is now.",
                })}
              </p>
            )}
          </>
        }
      >
        <EnterButton
          busy={isPending}
          disabled={sameAreas(chosen, current) || unchanged}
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

function FocusSheet({
  onOpenChange,
  open,
}: {
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup>
        <SheetHeader>
          <div className="flex flex-col gap-1">
            <DrawerTitle>{t("Where to focus")}</DrawerTitle>
            <DrawerDescription>
              {t({
                description:
                  "Under “Where to focus”, over the exam's subjects to pick from: the plan studies the picked ones before the others.",
                message: "The subjects you pick come first.",
              })}
            </DrawerDescription>
          </div>
        </SheetHeader>

        {open && <FocusChoices onSaved={() => onOpenChange(false)} />}
      </DrawerPopup>
    </Drawer>
  );
}

/** Already open, for a link to the Plan that asks for it. */
export function ArrivalFocusSheet() {
  const [open, setOpen] = useState(true);
  return <FocusSheet onOpenChange={setOpen} open={open} />;
}

function useFocusNames(): string | null {
  const format = useFormatter();
  const { plan } = usePlanScreen();
  const focused = listFocusChoices(plan.areas).filter((area) => area.focused);

  return focused.length > 0
    ? format.list(
        focused.map((area) => area.name),
        { type: "unit" },
      )
    : null;
}

/** Which of an exam's subjects come first; a plan of one subject has none to put before others. */
export function FocusRow() {
  const t = useExtracted();
  const { goal, plan } = usePlanScreen();
  const [open, setOpen] = useSharedState("open", false);
  const names = useFocusNames();

  if (goal.kind !== "exam" || listFocusChoices(plan.areas).length < 2) {
    return null;
  }

  return (
    <>
      <ListRowButton aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <ListRowLeading>
          <ListRowIcon>
            <TargetIcon />
          </ListRowIcon>
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle>{t("Where to focus")}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing>{names ?? t("Not set")}</ListRowTrailing>
        </ListRowBody>
      </ListRowButton>
      <FocusSheet onOpenChange={setOpen} open={open} />
    </>
  );
}
