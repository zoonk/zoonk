"use client";

import { type WritingCost } from "@/components/courses/writing-price";
import { useLanguageName } from "@/components/given/given-title";
import { useShelfKinds } from "@/components/shelves";
import { type FoundInLibrary, searchLibraryAction } from "@/lib/actions/library-actions";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { safeAsync } from "@zoonk/utils/error";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { CourseIdeas } from "./course-ideas";
import { FoundCourses, FoundLanguage } from "./found-courses";
import { LanguageTile } from "./shelf-link";
import { SHELF_GRID_CLASS } from "./shelf-tile";

const PAUSE_MS = 350;
const LEAST_LETTERS = 2;

type Found = { library: FoundInLibrary; words: string };

function useTypedLanguage(words: string): SupportedLocale | null {
  const nameOf = useLanguageName();
  const typed = new Set(words.toLowerCase().split(/[^\p{L}]+/u));
  return SUPPORTED_LOCALES.find((language) => typed.has(nameOf(language).toLowerCase())) ?? null;
}

/** An answer to words they already changed is dropped. */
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
        setFound({ library: answer.data, words: asked });
      } else {
        failed();
      }
    }, pause);
  };

  const asked = words.trim();

  return {
    asked: asked.length < LEAST_LETTERS ? null : asked,
    found: found?.words === asked ? found.library : null,
    search,
    words,
  };
}

export function LibrarySearch({
  company,
  cost,
  mayGive,
  opensOn = null,
  today,
}: {
  company: string;
  cost: WritingCost;
  mayGive: boolean;
  opensOn?: SupportedLocale | null;
  today: Date;
}) {
  const t = useExtracted();
  const nameOf = useLanguageName();
  const { languages } = useShelfKinds();
  const input = useRef<HTMLInputElement>(null);
  const { asked, found, search, words } = useLibrarySearch(company);
  const [taken, setTaken] = useState<SupportedLocale | null>(null);
  const typedLanguage = useTypedLanguage(words);
  const language = taken ?? typedLanguage;

  const pickLanguage = (picked: SupportedLocale) => {
    setTaken(picked);
    search(nameOf(picked), 0);
    globalThis.scrollTo({ top: 0 });
    input.current?.focus({ preventScroll: true });
  };

  const isPicked = useRef(false);

  useEffect(() => {
    if (opensOn && !isPicked.current) {
      isPicked.current = true;
      pickLanguage(opensOn);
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
              <FoundCourses company={company} found={found} words={asked} />
            ) : (
              <RowsSkeleton />
            ))}
        </div>
      ) : (
        <>
          <PageSection>
            <PageSectionTitle>
              {t({
                description:
                  "[language-subject] Title over languages a company can give its people to learn, such as English for work.",
                id: "languagesToLearn",
                message: "Languages",
              })}
            </PageSectionTitle>
            <div className={SHELF_GRID_CLASS}>
              {languages.map((one) => (
                <LanguageTile
                  company={company}
                  key={one.language}
                  language={one}
                  onPick={pickLanguage}
                />
              ))}
            </div>
          </PageSection>
          <CourseIdeas company={company} cost={cost} />
        </>
      )}
    </>
  );
}
