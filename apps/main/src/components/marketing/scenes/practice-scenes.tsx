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
import {
  Kind,
  Mono,
  SceneBody,
  SceneCard,
  SceneHead,
  SceneRow,
  SceneRows,
  WrongMark,
} from "./scene-kit";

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

/** A miss as the redesigned check shows it: the right answer heaviest, one reason, and "Saved". */
export async function SavedMiss() {
  const t = await getExtracted();

  return (
    <SceneCard>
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
              description: "Says a missed question went into the mistakes notebook.",
              message: "Saved",
            })}
          </span>
        </VerdictBarHeader>
        <p className="mt-3 text-xl leading-7 font-semibold tracking-[-0.02em]">{t("4% lower")}</p>
        <VerdictBarReason>
          {t("The drop is 20% of the higher price, so it takes off more than the raise added.")}
        </VerdictBarReason>
      </VerdictBar>
    </SceneCard>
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

/** Three saved mistakes, each with why it was missed and the practice that gets. */
export async function MistakeCauses() {
  const t = await getExtracted();

  return (
    <SceneCard>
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
    </SceneCard>
  );
}

function Bubble({ children, mine = false }: { children: ReactNode; mine?: boolean }) {
  return (
    <p
      className={cn(
        "max-w-[85%] rounded-2xl px-4 py-2.5 text-base leading-6",
        mine
          ? "bg-primary text-primary-foreground self-end rounded-br-md"
          : "bg-muted self-start rounded-bl-md",
      )}
    >
      {children}
    </p>
  );
}

/** Asking about the question you're on: the question as context, the answer, and what it keeps. */
export async function TutorChat() {
  const t = await getExtracted();

  return (
    <SceneCard>
      <SceneHead title={t("Ask")} />
      <SceneBody>
        <div className="bg-muted/60 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium">
          <Kind kind="lesson" />
          <span className="min-w-0 truncate">
            {t("About: A jacket's price goes up 20%, then drops 20%…")}
          </span>
        </div>
        <div className="mt-4 flex flex-col gap-3">
          <Bubble mine>{t("Why isn't it the same price? It went up 20 and down 20.")}</Bubble>
          <Bubble>
            {t(
              "The 20% off is taken from the higher price. Try it with $100: up to $120, then 20% of $120 is $24, so it ends at $96.",
            )}
          </Bubble>
          <Bubble mine>{t("Oh. So the second change is always on the new price?")}</Bubble>
        </div>
        <div className="mt-5 flex items-center gap-3 border-t pt-4">
          <NotebookPenIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
          <p className="text-muted-foreground min-w-0 grow text-sm">
            {t("Remembered: you mix up percent changes in a row")}
          </p>
          <span className="text-muted-foreground flex items-center gap-1 text-xs font-medium">
            <Undo2Icon aria-hidden="true" className="size-3.5" />
            {t("Undo")}
          </span>
        </div>
      </SceneBody>
    </SceneCard>
  );
}

/** What asking remembers about the learner, each line with its own undo. */
export async function TutorMemory() {
  const t = await getExtracted();

  const notes = [
    t("Studying for an exam in March"),
    t("Finds word problems hard"),
    t("Likes examples with money"),
  ];

  return (
    <SceneCard>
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
    </SceneCard>
  );
}
