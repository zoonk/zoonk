"use client";

import { type ReadyLesson } from "@zoonk/core/catalog/ready-lesson-contract";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { RowChevron, RowPlay } from "@zoonk/ui/components/row-chevron";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BookOpenIcon,
  GraduationCapIcon,
  LanguagesIcon,
  type LucideIcon,
  PlayIcon,
  SearchIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { SheetHeader } from "../_components/sheet-header";
import { SURFACE_CLASS } from "../_components/surface";
import { type ReadyLessonsRead, useReadyLessons } from "./ready-lessons-context";

const GOAL_ICON: Readonly<Record<ReadyLesson["kind"], LucideIcon>> = {
  exam: GraduationCapIcon,
  language: LanguagesIcon,
  learn: BookOpenIcon,
};

/** A search waits for the learner to stop typing for this long. */
const SEARCH_DELAY_MS = 250;

/** "Try a lesson" names the same thing everywhere: a row, a sheet and a lesson's end. */
function useTryLessonWords(): string {
  const t = useExtracted();

  return t({
    description:
      "Over a list of real lessons anyone can play now, to see how Zoonk works. One lesson each, never a whole course.",
    message: "Try a lesson",
  });
}

function LessonRow({
  hrefOf,
  lesson: { course, kind, lesson },
}: {
  hrefOf: (lessonId: string) => string;
  lesson: ReadyLesson;
}) {
  const Icon = GOAL_ICON[kind];

  return (
    <ListRowLink end={<RowPlay />} href={hrefOf(lesson.id)} lessonWritten>
      <ListRowIcon>
        <Icon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{course.title}</ListRowTitle>
        <ListRowDescription>{lesson.title}</ListRowDescription>
      </ListRowContent>
    </ListRowLink>
  );
}

type PageRequest = { cursor?: string; query: string };

type Shown = {
  /** The read that didn't arrive: "Try again" sends it again, and no page is read until then. */
  failed: PageRequest | null;
  lessons: readonly ReadyLesson[];
  loading: boolean;
  nextCursor: string | null;
  query: string;
};

/** The rows for what's typed: the page's own first rows when nothing is, then one page at a time. */
function useShownLessons({
  firstPage,
  read,
}: {
  firstPage: { lessons: readonly ReadyLesson[]; nextCursor: string | null };
  read: ReadyLessonsRead;
}) {
  const opening: Shown = { ...firstPage, failed: null, loading: false, query: "" };
  const [shown, setShown] = useState<Shown>(opening);
  const latest = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const load = async ({ cursor, query }: PageRequest) => {
    latest.current += 1;
    const asked = latest.current;
    const page = await read({ cursor, query: query || undefined }).catch(() => null);

    if (asked !== latest.current) {
      return;
    }

    setShown((current) =>
      page
        ? {
            failed: null,
            lessons: cursor ? [...current.lessons, ...page.lessons] : page.lessons,
            loading: false,
            nextCursor: page.nextCursor,
            query,
          }
        : { ...current, failed: { cursor, query }, loading: false },
    );
  };

  const search = (typed: string) => {
    const query = typed.trim();
    clearTimeout(timer.current);

    if (!query) {
      latest.current += 1;
      setShown(opening);
      return;
    }

    setShown((current) => ({ ...current, loading: true }));
    timer.current = setTimeout(() => void load({ query }), SEARCH_DELAY_MS);
  };

  const more = () => {
    if (shown.nextCursor && !shown.loading && !shown.failed) {
      setShown((current) => ({ ...current, loading: true }));
      void load({ cursor: shown.nextCursor, query: shown.query });
    }
  };

  const retry = () => {
    if (shown.failed && !shown.loading) {
      setShown((current) => ({ ...current, loading: true }));
      void load(shown.failed);
    }
  };

  return { more, retry, search, shown };
}

/** Reads the next page as the list's end scrolls into view. */
function NextPage({ onShown }: { onShown: () => void }) {
  return (
    <div
      aria-hidden="true"
      className="h-px"
      ref={(node) => {
        if (!node) {
          return;
        }

        const watcher = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            onShown();
          }
        });

        watcher.observe(node);
        return () => watcher.disconnect();
      }}
    />
  );
}

function ReadyLessonList({
  firstPage,
  hrefOf,
  read,
}: NonNullable<ReturnType<typeof useReadyLessons>>) {
  const t = useExtracted();
  const { more, retry, search, shown } = useShownLessons({ firstPage, read });
  const searching = shown.loading && shown.lessons.length === 0;

  return (
    <>
      <div className="px-6 pt-2 pb-3">
        <InputGroup className="h-11 rounded-lg">
          <InputGroupAddon>
            <SearchIcon aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            aria-label={t("Search lessons")}
            autoComplete="off"
            enterKeyHint="search"
            onChange={(event) => search(event.target.value)}
            placeholder={t("Search lessons")}
            type="search"
          />
        </InputGroup>
      </div>

      <DrawerContent aria-busy={shown.loading || undefined} className="min-h-[50dvh] pt-1">
        {shown.lessons.length > 0 && (
          <ListGroup data-slot="ready-lessons">
            {shown.lessons.map((lesson) => (
              <LessonRow hrefOf={hrefOf} key={lesson.lesson.id} lesson={lesson} />
            ))}
          </ListGroup>
        )}

        {!shown.loading && !shown.failed && shown.lessons.length === 0 && (
          <p className="text-muted-foreground py-6 text-sm">
            {t("No ready lesson matches “{query}”.", { query: shown.query })}
          </p>
        )}

        {shown.failed && (
          <Button className="mt-3 w-full" onClick={retry} variant="outline">
            {t("Try again")}
          </Button>
        )}

        {(searching || (shown.loading && shown.nextCursor)) && (
          <div className="flex justify-center py-4">
            <Spinner />
          </div>
        )}

        {shown.nextCursor && !shown.loading && !shown.failed && <NextPage onShown={more} />}
      </DrawerContent>
    </>
  );
}

/**
 * The lessons anyone can play now, with search: a sheet on a phone, a dialog on a computer. Opened by
 * `children`, its one trigger; nothing where no lesson is ready in the learner's language.
 */
function ReadyLessonsSheet({ children }: { children: React.ReactElement }) {
  const t = useExtracted();
  const title = useTryLessonWords();
  const lessons = useReadyLessons();

  if (!lessons) {
    return null;
  }

  return (
    <Drawer>
      <DrawerTrigger render={children} />

      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
          <DrawerDescription>
            {t({
              description:
                "Under the title of a list of real lessons that are already written, so they open at once.",
              message: "These lessons are ready to play now, no waiting.",
            })}
          </DrawerDescription>
        </SheetHeader>

        <ReadyLessonList {...lessons} />
      </DrawerPopup>
    </Drawer>
  );
}

/** The start page's way to play before any goal: one row between the goal's box and the examples. */
export function TryLessonRow({ className }: { className?: string }) {
  const title = useTryLessonWords();

  return (
    <ReadyLessonsSheet>
      <button
        className={cn(
          SURFACE_CLASS,
          "press hover:bg-muted/40 focus-visible:ring-ring/50 flex w-full items-center gap-3 p-3 text-left outline-none [--press-scale:0.99] focus-visible:ring-[3px]",
          className,
        )}
        data-slot="try-lesson-row"
        type="button"
      >
        <span
          aria-hidden="true"
          className="border-border flex size-9 shrink-0 items-center justify-center rounded-full border"
        >
          <PlayIcon className="size-4" />
        </span>
        <span className="flex-1 text-base font-medium">{title}</span>
        <RowChevron />
      </button>
    </ReadyLessonsSheet>
  );
}

/** A wait's one way out: a lesson that's ready, played while the learner's own is written. */
export function PlayLessonNowButton({ className }: { className?: string }) {
  const t = useExtracted();

  return (
    <ReadyLessonsSheet>
      <Button
        className={cn("w-full lg:w-auto", className)}
        icon={<PlayIcon aria-hidden="true" />}
        size="xl"
        variant="outline"
      >
        {t({
          description:
            "Opens a list of lessons that are already written, to play one while the learner's own first lesson is still being written.",
          message: "Play a lesson now",
        })}
      </Button>
    </ReadyLessonsSheet>
  );
}
