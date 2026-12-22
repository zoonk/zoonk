"use client";

import { MAX_GOAL_SOURCES } from "@zoonk/core/goals/goal-input-limits";
import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import {
  CircleAlertIcon,
  FileTextIcon,
  ImageIcon,
  LinkIcon,
  type LucideIcon,
  NotepadTextIcon,
  XIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { ChangeSaveError } from "../../_components/save-error";
import { type MaterialKind, type StartAttachment } from "./material-goal";

function isUnreadable(item: StartAttachment): boolean {
  return Boolean(item.missing || item.overBound) || item.readStatus === "unreadable";
}

/** Shown on a guest's material refused whole: what it's past, in a few words. */
function useOverBoundState(item: StartAttachment): string | null {
  const t = useExtracted();

  switch (item.overBound) {
    case "pages":
      return t({
        description:
          "On the chip of a file a visitor without an account attached, which wasn't added: it has more than one page, the most a visitor can add.",
        message: "More than one page",
      });
    case "characters":
      return t({
        description:
          "On the chip of a file or pasted text a visitor without an account attached, which wasn't added: it has more text than a visitor can add.",
        message: "Too much text",
      });
    case "size":
      return t({
        description:
          "On the chip of a file a visitor without an account attached, which wasn't added: it's bigger than 5 MB, the most a visitor can add.",
        message: "Over 5 MB",
      });
    case undefined:
      return null;
    default:
      return null;
  }
}

const KIND_ICONS = {
  file: FileTextIcon,
  image: ImageIcon,
  link: LinkIcon,
  text: NotepadTextIcon,
} satisfies Record<MaterialKind, LucideIcon>;

/** One slot for every state, so a read settling or a photo loading moves nothing. */
function ChipMark({ item }: { item: StartAttachment }) {
  if (item.readStatus === "reading" && !item.missing) {
    return <Spinner aria-hidden="true" className="shrink-0" />;
  }

  if (isUnreadable(item)) {
    return <CircleAlertIcon aria-hidden="true" className="size-4 shrink-0" />;
  }

  if (item.preview) {
    return (
      <span
        aria-hidden="true"
        className="rounded-meter size-4 shrink-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${item.preview})` }}
      />
    );
  }

  const Icon = KIND_ICONS[item.kind ?? "file"];
  return <Icon aria-hidden="true" className="size-4 shrink-0" />;
}

function useChipState(item: StartAttachment): string | null {
  const t = useExtracted();

  if (item.overBound) {
    return null;
  }

  if (item.missing) {
    return t({
      description:
        "Read by screen readers after the name of an attached file that's gone, so it must be added again.",
      message: "Can’t be read anymore",
    });
  }

  if (item.readStatus === "unreadable") {
    return t({
      description:
        "Read by screen readers after the name of an attached file, like a blurry photo of notes, where nothing could be read.",
      message: "Nothing on it could be read",
    });
  }

  return item.readStatus === "reading"
    ? t({
        description:
          "Read by screen readers after the name of an attached file, like a photo of notes, while it's still being read.",
        message: "Being read",
      })
    : null;
}

const CHIP_FOCUS_CLASS =
  "focus-visible:ring-ring/50 rounded-sm outline-none focus-visible:ring-[3px]";

/**
 * What a guest's material is past goes beside its name while 4rem of the name still fits, and under
 * it once it doesn't, as at large text sizes. The dot sits in a gutter before each part, which is
 * clipped at the start of a line.
 */
function RefusedWords({ name, reason }: { name: React.ReactNode; reason: string }) {
  return (
    <span className="min-w-0 overflow-x-clip">
      <span className="-ms-3.25 flex flex-wrap">
        <span className="max-w-max min-w-0 grow basis-19.25 ps-3.25">{name}</span>
        <span className="relative ps-3.25 font-medium before:absolute before:inset-s-1 before:font-normal before:content-['·'/'']">
          <span className="sr-only">{", "}</span>
          {reason}
        </span>
      </span>
    </span>
  );
}

/**
 * A pasted text opens to be read or put back; the other kinds only show what they are. In the box a
 * name is capped so chips share a row; shown alone it takes the room it has.
 */
function ChipName({
  capped,
  item,
  onOpen,
  title,
}: {
  capped: boolean;
  item: StartAttachment;
  onOpen?: (id: string) => void;
  title: string;
}) {
  const overBound = useOverBoundState(item);
  const name = <span className={cn("block truncate", capped && "max-w-56")}>{title}</span>;

  const body = (
    <>
      <ChipMark item={item} />
      {overBound ? <RefusedWords name={name} reason={overBound} /> : name}
    </>
  );

  if (item.text && onOpen) {
    return (
      <button
        className={cn("flex min-h-7 min-w-0 items-center gap-1.5 text-left", CHIP_FOCUS_CLASS)}
        onClick={() => onOpen(item.id)}
        type="button"
      >
        {body}
      </button>
    );
  }

  return <span className="flex min-w-0 items-center gap-1.5">{body}</span>;
}

function AttachedChip({
  item,
  onOpen,
  onRemove,
}: {
  item: StartAttachment;
  onOpen?: (id: string) => void;
  onRemove?: (id: string) => void;
}) {
  const t = useExtracted();
  const title = item.title || t("Your text");
  const unreadable = isUnreadable(item);
  const state = useChipState(item);

  return (
    <li
      className={cn(
        "flex min-h-9 max-w-full items-center gap-1 rounded-md py-1 pl-3 text-sm",
        onRemove ? "pr-1" : "pr-3",
        unreadable ? "bg-destructive/10 text-destructive-text dark:bg-destructive/20" : "bg-muted",
      )}
    >
      <ChipName capped={Boolean(onRemove)} item={item} onOpen={onOpen} title={title} />
      {state && <span className="sr-only">{`, ${state}`}</span>}

      {onRemove && (
        <Button
          aria-label={t("Remove {title}", { title })}
          className={cn(
            "size-7 shrink-0",
            unreadable && "hover:bg-destructive/20 hover:text-destructive-text",
          )}
          onClick={() => onRemove(item.id)}
          size="icon"
          type="button"
          variant="ghost"
        >
          <XIcon aria-hidden="true" />
        </Button>
      )}
    </li>
  );
}

function MissingLine({ items }: { items: StartAttachment[] }) {
  const t = useExtracted();
  const [only, ...others] = items;

  if (!only) {
    return null;
  }

  return others.length > 0
    ? t({
        description:
          "Under the learner's attached material when several items sent with their goal can't be read anymore.",
        message: "We can’t read some of your files anymore. Remove them and add them again.",
      })
    : t({
        description:
          "Under the learner's attached material when one item sent with their goal can't be read anymore. {title} is its name, like \"Cell cycle.pdf\".",
        message: "We can’t read “{title}” anymore. Remove it and add it again.",
        values: { title: only.title || t("Your text") },
      });
}

/** For files nothing could be read on; null when there are none. */
export function useNoWordsHint() {
  const t = useExtracted();

  return function noWordsHint(items: readonly { title: string }[]): string | null {
    const [only, ...others] = items;

    if (!only) {
      return null;
    }

    return others.length > 0
      ? t({
          description:
            "Under the learner's attached material when nothing could be read on several of their files, like blurry photos of notes. The files are marked in red above.",
          message: "We couldn’t read these files. Try sharper photos or paste the text.",
        })
      : t({
          description:
            'Under the learner\'s attached material when nothing could be read on one file, like a blurry photo of notes. {title} is its name, like "Notes.jpg".',
          message: "We couldn’t read “{title}”. Try a sharper photo or paste the text.",
          values: { title: only.title || t("Your text") },
        });
  };
}

function NoWordsLine({ items }: { items: StartAttachment[] }) {
  return useNoWordsHint()(items);
}

/** Gone files must be added again; files with nothing readable still go, so they get a hint instead. */
export function UnreadableNote({ items }: { items: readonly StartAttachment[] }) {
  const missing = items.filter((item) => item.missing);

  const noWords = items.filter(
    (item) => !item.missing && !item.overBound && item.readStatus === "unreadable",
  );

  if (missing.length === 0 && noWords.length === 0) {
    return null;
  }

  return (
    <ChangeSaveError expected>
      <MissingLine items={missing} /> <NoWordsLine items={noWords} />
    </ChangeSaveError>
  );
}

/** Without `onRemove` the chips only show what goes with the goal. */
export function AttachedChips({
  items,
  onOpen,
  onRemove,
}: {
  items: readonly StartAttachment[];
  onOpen?: (id: string) => void;
  onRemove?: (id: string) => void;
}) {
  const t = useExtracted();

  return (
    <ul aria-label={t("Your material")} className="flex flex-wrap gap-2" data-slot="material-chips">
      {items.map((item) => (
        <AttachedChip item={item} key={item.id} onOpen={onOpen} onRemove={onRemove} />
      ))}
    </ul>
  );
}

/** The paperclip is off once a goal has as much material as it can use. */
export function useMaterialFullLine() {
  const t = useExtracted();

  return t({
    description:
      "Under the learner's material on Start (files, photos, links or pasted texts) when they've added as many as a goal can use, so the paperclip is off. {count} is that limit, like 5.",
    message: "{count, number} is the most for one goal. Remove one to add another.",
    values: { count: MAX_GOAL_SOURCES },
  });
}
