"use client";

import { Button } from "@zoonk/ui/components/button";
import { useEscapeCancel } from "@zoonk/ui/hooks/use-keyboard";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { NEW_SCREENS, type NewScreen } from "./new-screens";

function Bar({ className }: { className?: string }) {
  return <span className={cn("bg-foreground/15 block h-1.5 rounded-full", className)} />;
}

function Dot({ isOn = false }: { isOn?: boolean }) {
  return (
    <span
      className={cn(
        "grid size-2.5 shrink-0 place-items-center rounded-full border",
        isOn && "bg-success text-background border-transparent",
      )}
    >
      {isOn && <CheckIcon className="size-2" strokeWidth={4} />}
    </span>
  );
}

function Choices({ right }: { right: number | null }) {
  return [0, 1, 2].map((index) => (
    <span className="flex items-center gap-1.5" key={index}>
      <Dot isOn={index === right} />
      <Bar className={index === 1 ? "w-10" : "w-14"} />
    </span>
  ));
}

function Card({ className }: { className?: string }) {
  return <span className={cn("block h-3.5 rounded-sm border", className)} />;
}

function Numbered({ children }: { children: React.ReactNode }) {
  return [1, 2, 3].map((number) => (
    <span className="flex items-center gap-1.5" key={number}>
      <span className="text-muted-foreground w-1.5 font-mono text-[0.5rem] leading-none">
        {number}
      </span>
      {children}
    </span>
  ));
}

/** What each kind of screen looks like to someone taking the lesson, drawn small. */
const SKETCHES: Record<NewScreen, React.ReactNode> = {
  example: (
    <>
      <Bar className="bg-foreground/40 w-12" />
      <Numbered>
        <Bar className="w-14" />
      </Numbered>
    </>
  ),
  explain: (
    <>
      <Bar className="bg-foreground/40 w-12" />
      <Bar className="w-full" />
      <Bar className="w-full" />
      <Bar className="w-10" />
    </>
  ),
  guess: (
    <>
      <Bar className="bg-foreground/40 w-16" />
      <Choices right={null} />
    </>
  ),
  match: (
    <span className="grid grid-cols-2 gap-x-3 gap-y-1.5">
      <Card />
      <Card />
      <Card className="border-success" />
      <Card className="border-success" />
      <Card />
      <Card />
    </span>
  ),
  order: (
    <Numbered>
      <Card className="flex-1" />
    </Numbered>
  ),
  question: (
    <>
      <Bar className="bg-foreground/40 w-16" />
      <Choices right={1} />
    </>
  ),
  recap: [0, 1, 2].map((index) => (
    <span className="flex items-center gap-1.5" key={index}>
      <CheckIcon className="text-success size-2.5" strokeWidth={3} />
      <Bar className={index === 1 ? "w-10" : "w-14"} />
    </span>
  )),
  sort: (
    <span className="grid grid-cols-2 gap-2">
      {[0, 1].map((group) => (
        <span className="flex flex-col gap-1.5 rounded-md border p-1.5" key={group}>
          <Bar className="bg-foreground/40 w-5" />
          <Card />
          {group === 0 && <Card />}
        </span>
      ))}
    </span>
  ),
};

function useScreenNames(): Record<NewScreen, string> {
  const t = useExtracted();

  return {
    example: t("Show an example"),
    explain: t("Explain something"),
    guess: t("Let them guess"),
    match: t("Match pairs"),
    order: t("Put steps in order"),
    question: t("Ask a question"),
    recap: t("Sum it up"),
    sort: t("Sort into groups"),
  };
}

/** Every kind of screen someone can write, each shown as people will see it. */
export function ScreenKinds({
  hasRecap,
  onPick,
}: {
  /** A lesson closes once. */
  hasRecap: boolean;
  onPick: (screen: NewScreen) => void;
}) {
  const names = useScreenNames();
  const shown = NEW_SCREENS.filter((screen) => screen !== "recap" || !hasRecap);

  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {shown.map((screen) => (
        <li className="flex" key={screen}>
          <button
            className="hover:bg-muted focus-visible:ring-ring/50 press flex w-full flex-col gap-3 rounded-xl border p-3 text-start outline-none focus-visible:ring-[3px]"
            onClick={() => onPick(screen)}
            type="button"
          >
            <span aria-hidden="true" className="flex h-14 w-full flex-col justify-center gap-1.5">
              {SKETCHES[screen]}
            </span>
            <span className="text-sm font-medium">{names[screen]}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Between two screens a quiet plus, and at the end a button with words. Both open the kinds in place. */
export function AddScreen({
  hasRecap,
  isLast = false,
  onAdd,
}: {
  hasRecap: boolean;
  isLast?: boolean;
  onAdd: (screen: NewScreen) => void;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const kinds = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open) {
      kinds.current?.querySelector("li button")?.scrollIntoView({ block: "nearest" });
      kinds.current?.querySelector<HTMLButtonElement>("li button")?.focus({ preventScroll: true });
    } else if (wasOpen.current) {
      opener.current?.focus();
    }

    wasOpen.current = open;
  }, [open]);

  useEscapeCancel(() => setOpen(false), { enabled: open });

  if (open) {
    return (
      <div
        aria-label={t("Add a screen")}
        className="my-3 flex flex-col gap-3 rounded-2xl border border-dashed p-3"
        ref={kinds}
        role="group"
      >
        <div className="flex items-center justify-between ps-1">
          <p className="text-sm font-medium">{t("Add a screen")}</p>
          <Button
            aria-label={t({ description: "Closes what's open.", message: "Close" })}
            onClick={() => setOpen(false)}
            size="icon"
            variant="ghost"
          >
            <XIcon aria-hidden="true" />
          </Button>
        </div>
        <ScreenKinds
          hasRecap={hasRecap}
          onPick={(screen) => {
            wasOpen.current = false;
            setOpen(false);
            onAdd(screen);
          }}
        />
      </div>
    );
  }

  return isLast ? (
    <Button
      className="mt-5 self-start"
      icon={<PlusIcon aria-hidden="true" />}
      onClick={() => setOpen(true)}
      ref={opener}
      size="lg"
      variant="outline"
    >
      {t("Add a screen")}
    </Button>
  ) : (
    <div className="flex h-10 items-center justify-center">
      <Button
        aria-label={t("Add a screen here")}
        className="text-muted-foreground"
        onClick={() => setOpen(true)}
        ref={opener}
        size="icon-sm"
        variant="ghost"
      >
        <PlusIcon aria-hidden="true" />
      </Button>
    </div>
  );
}
