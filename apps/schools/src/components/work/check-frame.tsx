"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type CheckItem, type CheckQueue } from "./use-check-queue";

const MAX_WORDS = 2000;
const FACE = 32;

export type CheckProps = { exitHref: string; item: CheckItem; queue: CheckQueue };

/** Whose it is and how far along the pile is, over the work and what to say of it. */
export function CheckFrame({
  exitHref,
  footer,
  item: { name, personId },
  menu,
  progress,
  queue: { index, total, undo },
  side,
  work,
}: CheckProps & {
  footer: React.ReactNode;
  /**
   * The "…", for what's done less often. It stands in place of how far along the pile is, which over one work's own
   * steps reads as theirs.
   */
  menu?: React.ReactNode;
  /** How far along this one is, when it's read one thing at a time. */
  progress?: React.ComponentProps<typeof TaskFrame>["progress"];
  /** What there is to say of it, in sight whatever is read of the work. */
  side: React.ReactNode;
  work: React.ReactNode;
}) {
  const t = useExtracted();

  return (
    <TaskFrame
      exitHref={exitHref}
      fit="always"
      footer={footer}
      headerEnd={
        <span className="flex items-center gap-1">
          {undo && (
            <Button
              aria-label={t("Undo the last one")}
              icon={<Undo2Icon aria-hidden="true" />}
              onClick={undo}
              size="icon-bar"
              variant="ghost"
            />
          )}
          {menu}
          {total > 1 && !menu && (
            <span className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
              {t({
                description: "Which one of several is on the screen, such as 1 of 3.",
                message: "{current, number} of {of, number}",
                values: { current: index + 1, of: total },
              })}
            </span>
          )}
        </span>
      }
      headerTitle={
        <h1 className="flex min-w-0 items-center gap-2.5 text-base font-semibold">
          <PersonFace isNamed person={{ id: personId, name: name.full }} size={FACE} />
          <span className="truncate">{name.short}</span>
        </h1>
      }
      progress={progress}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col lg:grid lg:grid-cols-[3fr_2fr] lg:gap-14 lg:px-8">
        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-8 lg:px-0 lg:pt-10"
          data-slot="check-work"
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- It scrolls, so a keyboard has to reach it.
          tabIndex={0}
        >
          {work}
        </div>
        {/* Where there's room its fields end on the page's own edge, and the focus ring around them isn't cut. */}
        <div className="border-border max-h-[58%] shrink-0 overflow-y-auto border-t px-4 pt-4 pb-4 lg:-mx-1 lg:max-h-none lg:border-t-0 lg:px-1 lg:pt-10">
          {side}
        </div>
      </div>
    </TaskFrame>
  );
}

/** What a teacher says of the whole of it: another try, or what its own words say. */
export function CheckEnd({
  children,
  queue: { say },
}: Pick<CheckProps, "queue"> & { children: React.ReactNode }) {
  const t = useExtracted();

  return (
    <>
      <Button onClick={() => say(true)} size="xl" variant="outline">
        {t("Another try")}
      </Button>
      <EnterButton onClick={() => say(false)}>{children}</EnterButton>
    </>
  );
}

/** What their teacher writes back. */
export function WordsBack({
  autoFocus = false,
  item: { name },
  queue: { change, draft },
}: Omit<CheckProps, "exitHref"> & { autoFocus?: boolean }) {
  const t = useExtracted();

  return (
    <Textarea
      aria-label={t("Words for {name}", { name: name.short })}
      autoFocus={autoFocus}
      className="min-h-28 text-base leading-7"
      maxLength={MAX_WORDS}
      onChange={(event) => change({ words: event.target.value })}
      placeholder={t("Write to {name}", { name: name.short })}
      value={draft.words}
    />
  );
}
