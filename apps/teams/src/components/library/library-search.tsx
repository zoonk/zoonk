"use client";

import { useLanguageName } from "@/components/given/given-title";
import { CourseArt, type ShelfCourse, useShelves } from "@/components/shelves";
import { type FoundChapter, searchLibraryAction } from "@/lib/actions/library-actions";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { safeAsync } from "@zoonk/utils/error";
import { SUPPORTED_LOCALES, type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { FoundChapters, FoundLanguage } from "./found-chapters";
import { SHELF_GRID_CLASS, SHELF_NAME_CLASS, SHELF_TILE_CLASS } from "./shelf-tile";

const PAUSE_MS = 350;
const LEAST_LETTERS = 2;

type Found = { chapters: FoundChapter[]; words: string };

/** A whole word of what was typed names one of the languages people can be given. */
function useTypedLanguage(words: string): SupportedLocale | null {
  const nameOf = useLanguageName();
  const typed = new Set(words.toLowerCase().split(/[^\p{L}]+/u));
  return SUPPORTED_LOCALES.find((language) => typed.has(nameOf(language).toLowerCase())) ?? null;
}

/** Asks once somebody stops typing. An answer to words they already changed is dropped. */
function useLibrarySearch(company: string) {
  const failed = useChangeSaveFailed();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef("");
  const [words, setWords] = useState("");
  const [found, setFound] = useState<Found | null>(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const search = (text: string, pause = PAUSE_MS) => {
    const asked = text.trim();
    latest.current = asked;
    setWords(text);
    clearTimeout(timer.current);

    if (asked.length < LEAST_LETTERS) {
      return;
    }

    timer.current = setTimeout(async () => {
      const { data: answer } = await safeAsync(() => searchLibraryAction(company, asked));

      if (latest.current !== asked) {
        return;
      }

      if (answer?.status === "ready") {
        setFound({ chapters: answer.data, words: asked });
      } else {
        failed();
      }
    }, pause);
  };

  const asked = words.trim();

  return {
    asked: asked.length < LEAST_LETTERS ? null : asked,
    found: found?.words === asked ? found.chapters : null,
    search,
    words,
  };
}

function ShelfTile({ course, onPick }: { course: ShelfCourse; onPick: () => void }) {
  return (
    <button className={SHELF_TILE_CLASS} onClick={onPick} type="button">
      <span className={SHELF_NAME_CLASS}>{course.name}</span>
      <CourseArt art={course.art} />
    </button>
  );
}

/** Any subject, typed or taken from a shelf. What zoonk.com has on it opens in place of the shelves. */
export function LibrarySearch({
  company,
  mayGive,
  subject,
  today,
}: {
  company: string;
  mayGive: boolean;
  /** A course of a shelf that somebody pressed on another page. */
  subject?: string;
  today: Date;
}) {
  const t = useExtracted();
  const shelves = useShelves();
  const input = useRef<HTMLInputElement>(null);
  const { asked, found, search, words } = useLibrarySearch(company);
  const [taken, setTaken] = useState<SupportedLocale | null>(null);
  const typedLanguage = useTypedLanguage(words);
  const language = taken ?? typedLanguage;

  const pick = ({ art, name }: ShelfCourse) => {
    setTaken("flag" in art && isValidLocale(art.flag) ? art.flag : null);
    search(name, 0);
    globalThis.scrollTo({ top: 0 });
    input.current?.focus({ preventScroll: true });
  };

  const isPicked = useRef(false);

  useEffect(() => {
    const course = shelves.flatMap(({ courses }) => courses).find(({ name }) => name === subject);

    if (course && !isPicked.current) {
      isPicked.current = true;
      pick(course);
    }
  });

  return (
    <>
      <label className="border-input focus-within:border-ring focus-within:ring-ring/50 flex h-14 items-center gap-3 rounded-2xl border px-4 focus-within:ring-[3px]">
        <SearchIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
        <span className="sr-only">{t("Search Zoonk’s courses")}</span>
        <input
          className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent text-base outline-none"
          onChange={(event) => {
            setTaken(null);
            search(event.target.value);
          }}
          placeholder={t({
            description: "Inside an empty search box over Zoonk's courses.",
            message: "Any subject…",
          })}
          ref={input}
          type="search"
          value={words}
        />
      </label>
      {asked ? (
        <div aria-live="polite" className="flex flex-col gap-8">
          {language && (
            <FoundLanguage company={company} language={language} mayGive={mayGive} today={today} />
          )}
          {!taken &&
            (found ? (
              <FoundChapters chapters={found} company={company} words={asked} />
            ) : (
              <RowsSkeleton />
            ))}
        </div>
      ) : (
        shelves.map(({ courses, name }) => (
          <PageSection key={name}>
            <PageSectionTitle>{name}</PageSectionTitle>
            <div className={SHELF_GRID_CLASS}>
              {courses.map((course) => (
                <ShelfTile course={course} key={course.name} onPick={() => pick(course)} />
              ))}
            </div>
          </PageSection>
        ))
      )}
    </>
  );
}
