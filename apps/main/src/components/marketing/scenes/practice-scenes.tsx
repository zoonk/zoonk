import { ProductWindow } from "@/components/public/product-window";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import {
  VerdictBar,
  VerdictBarHeader,
  VerdictBarReason,
} from "@zoonk/learn/_components/verdict-bar";
import { cn } from "@zoonk/ui/lib/utils";
import {
  CircleQuestionMarkIcon,
  DicesIcon,
  FlagTriangleRightIcon,
  type LucideIcon,
  NotebookPenIcon,
  Undo2Icon,
} from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { Mono, SceneBody, SceneHead, SceneRow, SceneRows, WrongMark } from "./scene-kit";

type OptionState = "right" | "wrong" | null;

function Option({ children, state }: { children: ReactNode; state: OptionState }) {
  return (
    <li
      className={cn(
        "flex min-h-11 items-center justify-between gap-3 rounded-xl border px-3.5 text-sm font-medium",
        state === "wrong" && "border-destructive/60",
        state === "right" && "border-success",
        !state && "text-muted-foreground",
      )}
    >
      {children}
      {state && (
        <span
          className={cn(
            "flex size-5 items-center justify-center rounded-full",
            state === "wrong" ? "bg-destructive" : "bg-success",
          )}
        >
          {state === "wrong" ? (
            <WrongMark className="size-3 text-white" />
          ) : (
            <DoneMark className="size-3 text-white" />
          )}
        </span>
      )}
    </li>
  );
}

export async function SavedMiss() {
  const t = await getExtracted("marketing");

  return (
    <ProductWindow>
      <SceneBody className="pb-6">
        <p className="text-lg leading-6 font-semibold tracking-[-0.02em]">
          {t("A jacket's price goes up 20%, then drops 20%. The final price is:")}
        </p>
        <ul className="mt-4 flex flex-col gap-2">
          <Option state="wrong">{t("The same as before")}</Option>
          <Option state="right">{t("4% lower")}</Option>
          <Option state={null}>{t("4% higher")}</Option>
        </ul>
      </SceneBody>
      <VerdictBar
        className="border-destructive bg-destructive/10 border-t-2 px-5 pt-4 pb-5 sm:px-6"
        tone="wrong"
      >
        <VerdictBarHeader>
          <span className="text-destructive-text text-sm font-medium">{t("Not quite")}</span>
          <span className="text-muted-foreground ms-auto flex items-center gap-1.5 text-xs font-medium">
            <NotebookPenIcon aria-hidden="true" className="size-3.5" />
            {t({
              description: "[item-status] Says a missed question went into the mistakes notebook.",
              message: "Saved",
            })}
          </span>
        </VerdictBarHeader>
        <p className="mt-3 text-xl leading-7 font-semibold tracking-[-0.02em]">{t("4% lower")}</p>
        <VerdictBarReason>
          {t("The drop is 20% of the higher price, so it takes off more than the raise added.")}
        </VerdictBarReason>
      </VerdictBar>
    </ProductWindow>
  );
}

function CauseCard({
  cause,
  icon: Icon,
  prompt,
  title,
}: {
  cause: string;
  icon: LucideIcon;
  prompt: string;
  title: string;
}) {
  return (
    <div className="border-b px-5 py-4 last:border-b-0 sm:px-6">
      <div className="flex items-center gap-3">
        <span className="flex h-5 w-4 shrink-0 items-center justify-center">
          <WrongMark />
        </span>
        <span className="min-w-0 grow text-sm font-semibold">{title}</span>
      </div>
      <div className="mt-2.5 ps-7">
        <span className="bg-warning/15 text-warning-text inline-flex h-5.5 items-center gap-1.5 rounded-sm px-2 text-xs font-medium">
          <Icon aria-hidden="true" className="size-3" />
          {cause}
        </span>
      </div>
      <p className="mt-2.5 ps-7 text-base leading-6">{prompt}</p>
    </div>
  );
}

export async function MistakeCauses() {
  const t = await getExtracted("marketing");

  return (
    <ProductWindow>
      <SceneHead title={t("Practice mistakes")} trail={<Mono>{t("1 of 3")}</Mono>} />
      <CauseCard
        cause={t("Fell for a trap")}
        icon={FlagTriangleRightIcon}
        prompt={t("There's a trap in here. Find it before you answer.")}
        title={t("Combine percent changes in a row")}
      />
      <CauseCard
        cause={t("Didn't know it")}
        icon={CircleQuestionMarkIcon}
        prompt={t("The idea first, then put it to use.")}
        title={t("Solve series circuits")}
      />
      <CauseCard
        cause={t("Guessed")}
        icon={DicesIcon}
        prompt={t("Only answer when you're sure. Saying you're not sure is fine.")}
        title={t("Read a value off a graph")}
      />
    </ProductWindow>
  );
}

export async function TutorMemory() {
  const t = await getExtracted("marketing");

  const notes = [
    t("Studying for an exam in March"),
    t("Finds word problems hard"),
    t("Likes examples with money"),
  ];

  return (
    <ProductWindow>
      <SceneHead title={t("What it remembers")} />
      <SceneBody className="py-2">
        <SceneRows>
          {notes.map((note) => (
            <SceneRow
              key={note}
              lead={
                <NotebookPenIcon aria-hidden="true" className="text-muted-foreground size-3.5" />
              }
              trail={
                <span className="text-muted-foreground flex items-center gap-1 text-xs font-medium">
                  <Undo2Icon aria-hidden="true" className="size-3.5" />
                  {t("Undo")}
                </span>
              }
            >
              {note}
            </SceneRow>
          ))}
        </SceneRows>
      </SceneBody>
    </ProductWindow>
  );
}
