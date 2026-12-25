import { type ReadyLesson } from "@zoonk/core/catalog/ready-lesson-contract";
import { Button } from "@zoonk/ui/components/button";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { RowPlay } from "@zoonk/ui/components/row-chevron";
import { Spinner } from "@zoonk/ui/components/spinner";
import {
  BookOpenIcon,
  GraduationCapIcon,
  LanguagesIcon,
  type LucideIcon,
  SearchIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { type ReadyLessonsRead, type useReadyLessons } from "./ready-lessons-context";

const GOAL_ICON: Readonly<Record<ReadyLesson["kind"], LucideIcon>> = {
  exam: GraduationCapIcon,
  language: LanguagesIcon,
  learn: BookOpenIcon,
};

/** A search waits for the learner to stop typing for this long. */
const SEARCH_DELAY_MS = 250;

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

  useEffect(() => () => clearTimeout(timer.current), []);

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
    latest.current += 1;

    if (!query) {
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

export function ReadyLessonList({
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
            <Spinner aria-label={t("Loading")} />
          </div>
        )}

        {shown.nextCursor && !shown.loading && !shown.failed && <NextPage onShown={more} />}
      </DrawerContent>
    </>
  );
}
