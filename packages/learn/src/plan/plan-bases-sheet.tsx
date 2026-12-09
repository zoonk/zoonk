"use client";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { LayersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { EnterButton } from "../_components/enter-button";
import { QUIET_ACTION_CLASS } from "../_components/quiet-disclosure";
import { SheetHeader } from "../_components/sheet-header";
import { PlanEffectDiff, PlanEffectNote } from "../plan-diff/plan-effect-diff";
import {
  AllBasesChoice,
  BasesBySubject,
  chooseFor,
  getSharedChoice,
  listOpen,
} from "./plan-bases-choices";
import { PlanChangeApplied } from "./plan-change-applied";
import { type PlanChangeOutcome, usePlanScreen } from "./plan-context";
import { type BasesPreview, useBasesPreview } from "./use-bases-preview";
import { type BaseChoice, type PlanBase, type PlanBases } from "./use-bases-texts";
import { usePlanChange } from "./use-plan-change";

type Choices = ReadonlyMap<string, BaseChoice>;

function toChoices(items: readonly PlanBase[]): Map<string, BaseChoice> {
  return new Map(items.map((item) => [item.skillId, item.choice]));
}

function BasesFooter({
  isPending,
  onSave,
  onRetry,
  preview,
}: {
  isPending: boolean;
  onSave: () => void;
  onRetry: () => void;
  preview: BasesPreview;
}) {
  const t = useExtracted();
  const saveButton = useRef<HTMLButtonElement>(null);

  // Try again gives way to the check: the keyboard waits on Save, which opens once it's done.
  const retry = () => {
    onRetry();
    saveButton.current?.focus();
  };

  // The note's room is there before a pick, so picking, checking and the answer move nothing.
  const note = () => {
    if (preview.status === "ready" && preview.effect) {
      return <PlanEffectDiff effect={preview.effect} />;
    }

    if (preview.status === "failed") {
      return (
        <PlanEffectNote
          action={
            <button className={QUIET_ACTION_CLASS} onClick={retry} type="button">
              {t("Try again")}
            </button>
          }
        >
          {t("We couldn't check what changes.")}
        </PlanEffectNote>
      );
    }

    return preview.status === "loading" ? (
      <PlanEffectNote busy>{t("Checking what changes…")}</PlanEffectNote>
    ) : (
      <PlanEffectNote>{t("Your plan stays as it is.")}</PlanEffectNote>
    );
  };

  return (
    <DrawerFooter note={<div aria-live="polite">{note()}</div>}>
      <EnterButton
        busy={isPending}
        disabled={preview.status !== "ready"}
        onClick={onSave}
        ref={saveButton}
        size="lg"
      >
        {t("Save")}
      </EnterButton>
    </DrawerFooter>
  );
}

function BasesChoices({ bases, onDone }: { bases: PlanBases; onDone: () => void }) {
  const { basesAdvice } = usePlanScreen();
  const { change, isPending } = usePlanChange();
  const [draft, setDraft] = useState<Choices>(() => toChoices(bases.items));
  const [outcome, setOutcome] = useState<PlanChangeOutcome | null>(null);
  const choiceOf = (item: PlanBase) => draft.get(item.skillId) ?? item.choice;

  const changed = bases.items.flatMap((item) => {
    const choice = choiceOf(item);
    return choice === item.choice ? [] : [{ choice, skillId: item.skillId }];
  });

  const { preview, retry } = useBasesPreview(changed);

  if (outcome?.status === "applied" && outcome.change) {
    return <PlanChangeApplied change={outcome.change} icon={LayersIcon} onDone={onDone} />;
  }

  const areas = [...Map.groupBy(bases.items, (item) => item.area)];
  const shared = getSharedChoice(listOpen(bases.items), choiceOf);

  const save = () => {
    if (isPending || preview.status !== "ready") {
      return;
    }

    void change([{ choices: changed, kind: "setBaseChoices" }], (saved) => {
      if (saved?.status === "applied" && saved.change) {
        setOutcome(saved);
      } else if (saved) {
        onDone();
      }
    });
  };

  const choose = (skillIds: string[], choice: BaseChoice) =>
    setDraft(
      new Map([
        ...draft,
        ...bases.items
          .filter((item) => skillIds.includes(item.skillId))
          .map((item) => [item.skillId, chooseFor(item, choice, choiceOf(item))] as const),
      ]),
    );

  return (
    <>
      <DrawerContent className="flex flex-col gap-5 pt-2">
        <AllBasesChoice
          items={bases.items}
          onChoose={(choice) =>
            choose(
              bases.items.map((item) => item.skillId),
              choice,
            )
          }
          readOnly={isPending}
          recommended={basesAdvice.recommended}
          value={shared}
        />

        {areas.length > 1 && (
          <BasesBySubject
            areas={areas}
            choiceOf={choiceOf}
            defaultOpen={getSharedChoice(listOpen(bases.items), (item) => item.choice) === null}
            onChoose={choose}
            readOnly={isPending}
          />
        )}
      </DrawerContent>

      <BasesFooter isPending={isPending} onRetry={retry} onSave={save} preview={preview} />
    </>
  );
}

/** Opening the sheet is the learner's ask for a recommendation, so the tap that opens it sends it. */
export function useBasesSheet() {
  const { basesAdvice } = usePlanScreen();
  const [open, setOpen] = useState(false);

  const show = () => {
    setOpen(true);
    basesAdvice.ask();
  };

  return { open, setOpen, show };
}

export function PlanBasesSheet({
  bases,
  onOpenChange,
  open,
}: {
  bases: PlanBases;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup>
        <SheetHeader>
          <div className="flex flex-col gap-1">
            <DrawerTitle>{t("Prerequisites")}</DrawerTitle>
            <DrawerDescription>
              {t("What your topics build on. Choose how much to study.")}
            </DrawerDescription>
          </div>
        </SheetHeader>

        {open && <BasesChoices bases={bases} onDone={() => onOpenChange(false)} />}
      </DrawerPopup>
    </Drawer>
  );
}
