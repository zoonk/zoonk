"use client";

import { CourseArt, type ShelfCourse } from "@/components/shelves";
import { getCompanyPath } from "@/lib/company-paths";
import { getLanguagePath } from "@/lib/library-paths";
import { NEW_COURSE_PATH } from "@/lib/training-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { carryNeed } from "./carried-need";
import { SHELF_NAME_CLASS, SHELF_TILE_CLASS } from "./shelf-tile";

/** A language is there to give. Any other is written for whoever asks, so it opens as if they had typed its name. */
export function ShelfLink({
  company,
  course: { art, name },
  onPickLanguage,
}: {
  company: string;
  course: ShelfCourse;
  /** On the page that shows a language itself. */
  onPickLanguage?: (language: SupportedLocale) => void;
}) {
  const language = "flag" in art ? art.flag : null;

  const tile = (
    <>
      <span className={SHELF_NAME_CLASS}>{name}</span>
      <CourseArt art={art} />
    </>
  );

  if (language && onPickLanguage) {
    return (
      <button className={SHELF_TILE_CLASS} onClick={() => onPickLanguage(language)} type="button">
        {tile}
      </button>
    );
  }

  return (
    <LearnLink
      className={SHELF_TILE_CLASS}
      href={getCompanyPath(company, language ? getLanguagePath(language) : NEW_COURSE_PATH)}
      onClick={() => carryNeed(language ? "" : name)}
    >
      {tile}
    </LearnLink>
  );
}
