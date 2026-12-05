"use client";

import { BOTTOM_BAR_ROOM_CLASS } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useEscapeCancel } from "@zoonk/ui/hooks/use-keyboard";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronLeftIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { createContext, use, useEffect, useId, useMemo, useRef, useState } from "react";
import { ListRowButton, ListRowContent, ListRowTitle } from "./list-group";
import { QuestionActions, QuestionBack } from "./question-actions";
import { SheetHeader } from "./sheet-header";
import { useTaskAsideShown } from "./task-header";
import { TASK_ASIDE_HEADER_CLASS, TASK_ASIDE_PLACE_CLASS } from "./task-layout";
import { VerdictBarDoor } from "./verdict-bar";

type VerdictExplainState = {
  /** True where Explain opens in the aside's place: a task that has an aside, while it shows. */
  beside: boolean;
  /** True while Explain shows in the aside's place: Esc is then its own, so the task's ✕ holds it. */
  docked: boolean;
  open: boolean;
  panelId: string;
  rowRef: React.RefObject<HTMLButtonElement | null>;
  setOpen: (open: boolean) => void;
};

const VerdictExplainContext = createContext<VerdictExplainState | null>(null);

export function useVerdictExplain(): VerdictExplainState {
  const state = use(VerdictExplainContext);

  if (!state) {
    throw new Error("Explain's row and panel sit inside VerdictExplain");
  }

  return state;
}

/**
 * Explain's open state, shared by the verdict bar's row and the panel it opens. Closing gives focus
 * back to the row at every size.
 */
export function VerdictExplain({
  children,
  onOpenChange,
  open: controlled,
}: {
  children: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
}) {
  const [own, setOwn] = useState(false);
  const [hasAside, setHasAside] = useState(true);
  const rowRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const beside = useTaskAsideShown() && hasAside;
  const open = controlled ?? own;

  const state = useMemo<VerdictExplainState>(
    () => ({
      beside,
      docked: open && beside,
      open,
      panelId,
      rowRef,
      setOpen: (next) => {
        if (next) {
          setHasAside(Boolean(rowRef.current?.closest("[data-aside]")));
        }

        setOwn(next);
        onOpenChange?.(next);
      },
    }),
    [beside, onOpenChange, open, panelId],
  );

  return <VerdictExplainContext value={state}>{children}</VerdictExplainContext>;
}

/** The verdict bar's one row, which opens everything the bar leaves out. */
export function VerdictExplainRow({ className }: { className?: string }) {
  const t = useExtracted();
  const { open, panelId, rowRef, setOpen } = useVerdictExplain();

  return (
    <VerdictBarDoor className={className}>
      <ListRowButton
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-slot="verdict-explain-row"
        onClick={() => setOpen(!open)}
        ref={rowRef}
      >
        <ListRowContent>
          <ListRowTitle>
            {t({
              description:
                "A row under a checked answer that opens the full explanation of that answer.",
              message: "Explain",
            })}
          </ListRowTitle>
        </ListRowContent>
      </ListRowButton>
    </VerdictBarDoor>
  );
}

function useExplainTitle(): string {
  const t = useExtracted();

  return t({
    description: "Title of the panel that explains a checked answer in full.",
    message: "Explain",
  });
}

function DockedExplain({ children }: { children: React.ReactNode }) {
  const t = useExtracted();
  const title = useExplainTitle();
  const { panelId, rowRef, setOpen } = useVerdictExplain();
  const section = useRef<HTMLElement>(null);

  const close = () => {
    setOpen(false);
    rowRef.current?.focus({ preventScroll: true });
  };

  useEscapeCancel(close, { enabled: true });

  useEffect(() => {
    section.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section
      aria-label={title}
      className={cn(
        "bg-background top-0 bottom-(--task-aside-bottom) z-40 flex flex-col outline-none",
        TASK_ASIDE_PLACE_CLASS,
      )}
      data-aside-cover=""
      data-slot="verdict-explain-docked"
      id={panelId}
      ref={section}
      tabIndex={-1}
    >
      <div className={TASK_ASIDE_HEADER_CLASS}>
        <Button
          className="text-muted-foreground"
          edge="start"
          onClick={close}
          size="sm"
          variant="ghost"
        >
          <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
          {t("Back")}
        </Button>

        <p
          aria-hidden="true"
          className="text-muted-foreground min-w-0 truncate text-xs font-medium"
        >
          {title}
        </p>
      </div>

      <div
        className="px-frame scroll-fade-b flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pt-px pb-6"
        data-slot="verdict-explain-body"
      >
        {children}
      </div>
    </section>
  );
}

/**
 * Where Explain opens: a sheet at full height on a phone and in a task without an aside, the
 * aside's place where a task's aside shows. The screen fills it. `bar` is the task's own row of actions (the way back, which closes
 * Explain, the main action, the buddy at its end), drawn as the sheet's foot so every control keeps
 * its place; beside the task the bar itself stays in view.
 */
export function VerdictExplainPanel({
  bar,
  children,
}: {
  bar: React.ReactNode;
  children: React.ReactNode;
}) {
  const title = useExplainTitle();
  const { beside, open, panelId, rowRef, setOpen } = useVerdictExplain();

  if (beside) {
    return open ? <DockedExplain>{children}</DockedExplain> : null;
  }

  return (
    <Drawer onOpenChange={setOpen} open={open}>
      <DrawerPopup
        className="max-sm:h-full max-sm:max-h-none"
        data-slot="verdict-explain-sheet"
        finalFocus={rowRef}
        id={panelId}
        opensOnField={false}
      >
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>

        <DrawerContent className="flex flex-1 flex-col gap-6 pt-2">{children}</DrawerContent>

        <div
          className={cn("border-border shrink-0 border-t px-6", BOTTOM_BAR_ROOM_CLASS)}
          data-slot="verdict-explain-bar"
        >
          {bar}
        </div>
      </DrawerPopup>
    </Drawer>
  );
}

/**
 * The sheet's foot for a task whose bar has no way back: one that closes Explain, then the task's
 * main action (`children`) and the buddy (`ask`), where the bar draws them.
 */
export function VerdictExplainActions({
  ask,
  children,
}: {
  ask?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { setOpen } = useVerdictExplain();

  return (
    <QuestionActions ask={ask}>
      <QuestionBack onClick={() => setOpen(false)} />
      {children}
    </QuestionActions>
  );
}
