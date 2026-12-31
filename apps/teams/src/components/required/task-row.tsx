"use client";

import { TickCircle } from "@/components/tick-circle";
import { CourseChip } from "@zoonk/learn/_components/course-cover";
import {
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

type Task = {
  /** What about it needs a look, such as the day its law changes. */
  chip?: string;
  isDone?: boolean;
  title: string;
};

function TaskWords({ chip, isDone = false, title, trailing }: Task & { trailing?: string }) {
  const t = useExtracted();

  return (
    <>
      <ListRowContent>
        <ListRowTitle className={cn(isDone && "text-muted-foreground font-normal")}>
          {title}
          {isDone && <span className="sr-only">{t(", done")}</span>}
        </ListRowTitle>
      </ListRowContent>
      {(chip || trailing) && (
        <ListRowTrailing className="font-sans">
          {chip ? <CourseChip>{chip}</CourseChip> : trailing}
        </ListRowTrailing>
      )}
    </>
  );
}

/** One thing the company itself has to do. A press opens it, and nothing on the row is a tick. */
export function TaskRow({
  open,
  ...task
}: Task & { open: { href: string } | { onClick: () => void }; trailing?: string }) {
  const inside = (
    <>
      <ListRowLeading>
        <TickCircle isDone={task.isDone} />
      </ListRowLeading>
      <TaskWords {...task} />
    </>
  );

  return "href" in open ? (
    <ListRowLink href={open.href}>{inside}</ListRowLink>
  ) : (
    <ListRowButton onClick={open.onClick}>{inside}</ListRowButton>
  );
}

/** One somebody ticks by hand: its circle is a button of its own, beside the row that says what it is. */
export function TickRow({
  busy,
  onOpen,
  onTick,
  ...task
}: Task & { busy: boolean; onOpen: () => void; onTick: () => void }) {
  const t = useExtracted();
  const { isDone = false, title } = task;

  return (
    <div className="flex items-center gap-3">
      <Button
        aria-label={t({
          description: "A button. Says something on a list is done. {title} is that thing.",
          message: "Mark “{title}” as done",
          values: { title },
        })}
        aria-pressed={isDone}
        busy={busy}
        className="relative size-5 rounded-full border-0 after:absolute after:-inset-2.5"
        onClick={onTick}
        size="icon-sm"
        variant="ghost"
      >
        <TickCircle isDone={isDone} />
      </Button>
      <ListRowButton className="flex-1" onClick={onOpen}>
        <TaskWords {...task} />
      </ListRowButton>
    </div>
  );
}
