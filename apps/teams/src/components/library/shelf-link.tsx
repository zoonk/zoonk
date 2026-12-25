"use client";

import { CourseArt, type ShelfCourse } from "@/components/shelves";
import { getCompanyPath } from "@/lib/company-paths";
import { getShelfLanguagePath } from "@/lib/library-paths";
import { NEW_COURSE_PATH } from "@/lib/training-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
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
  onPickLanguage?: () => void;
}) {
  const isLanguage = "flag" in art;

  const tile = (
    <>
      <span className={SHELF_NAME_CLASS}>{name}</span>
      <CourseArt art={art} />
    </>
  );

  if (isLanguage && onPickLanguage) {
    return (
      <button className={SHELF_TILE_CLASS} onClick={onPickLanguage} type="button">
        {tile}
      </button>
    );
  }

  return (
    <LearnLink
      className={SHELF_TILE_CLASS}
      href={
        isLanguage
          ? getShelfLanguagePath({ company, name })
          : getCompanyPath(company, NEW_COURSE_PATH)
      }
      onClick={() => carryNeed(isLanguage ? "" : name)}
    >
      {tile}
    </LearnLink>
  );
}
