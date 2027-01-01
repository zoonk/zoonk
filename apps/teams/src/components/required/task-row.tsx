"use client";

import { SettleCard } from "@/components/look/settle-card";
import { TickCircle } from "@/components/tick-circle";
import { CourseChip } from "@zoonk/learn/_components/course-cover";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import {
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { LearnLink } from "@zoonk/learn/learn-link";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { createContext, use } from "react";

const NextContext = createContext(false);

/** What's inside is the one thing to do next, so it's a card with its button and not a row. */
export function NextTask({ children }: { children: React.ReactNode }) {
  return <NextContext value>{children}</NextContext>;
}

type Open = { href: string } | { onClick: () => void };

type Task = {
  /** What about it needs a look, such as the day its law changes. */
  chip?: string;
  isDone?: boolean;
  title: string;
  /** For how many. */
  trailing?: string;
};

/** How it looks while it's next: a picture of what it's about, and its button. */
type Next = { action: string; picture: StickerName };

const PICTURE_SIZE = 56;

export function TaskPicture({ name }: { name: StickerName }) {
  return (
    <LessonPicture className="size-14 shrink-0" picture={getSticker(name)} size={PICTURE_SIZE} />
  );
}

function TaskCard({ action, chip, open, picture, title, trailing }: Task & Next & { open: Open }) {
  const look = { size: "lg", variant: "outline" } as const;

  return (
    <SettleCard line={chip ?? trailing} picture={<TaskPicture name={picture} />} title={title}>
      {"href" in open ? (
        <LearnLink className={buttonVariants(look)} data-slot="button" href={open.href}>
          {action}
        </LearnLink>
      ) : (
        <Button onClick={open.onClick} {...look}>
          {action}
        </Button>
      )}
    </SettleCard>
  );
}

function TaskWords({ chip, isDone = false, title, trailing }: Task) {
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
export function TaskRow({ action, open, picture, ...task }: Task & Next & { open: Open }) {
  if (use(NextContext)) {
    return <TaskCard action={action} open={open} picture={picture} {...task} />;
  }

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
  action,
  busy,
  onOpen,
  onTick,
  picture,
  ...task
}: Task & Next & { busy: boolean; onOpen: () => void; onTick: () => void }) {
  const t = useExtracted();
  const isNext = use(NextContext);
  const { isDone = false, title } = task;

  // Its tick is in what it opens, so a second press on the same spot never ticks the one after it.
  if (isNext) {
    return <TaskCard action={action} open={{ onClick: onOpen }} picture={picture} {...task} />;
  }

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
