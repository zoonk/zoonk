import {
  type Interest,
  type ProfileLink,
  type ProfileRole,
  type ProfileSkill,
  type Project,
} from "@zoonk/db";
import { type PageWord } from "../../safety/refused-words";

/** What each kind of row says in someone's own words. */
const WORDS = {
  interests: ({ line, title }: Pick<Interest, "line" | "title">) => [title, line],
  links: ({ url }: Pick<ProfileLink, "url">) => [url],
  projects: ({ about, line, title, url }: Pick<Project, "about" | "line" | "title" | "url">) => [
    title,
    line,
    about,
    url,
  ],
  roles: ({ line, placeName, title }: Pick<ProfileRole, "line" | "placeName" | "title">) => [
    title,
    placeName,
    line,
  ],
  skills: ({ name }: Pick<ProfileSkill, "name">) => [name],
} as const;

/** What others read in a row that `next` has and `before` didn't show them. */
function newWords({
  before,
  id,
  next,
}: {
  before: readonly (string | null)[];
  id: string;
  next: readonly (string | null)[];
}): PageWord[] {
  return next.flatMap((text) => (text && !before.includes(text) ? [{ id, text }] : []));
}

type Rows = { [Section in keyof typeof WORDS]: Parameters<(typeof WORDS)[Section]>[0] };

/** Every word of a row that's about to show. */
export function wordsOf<Section extends keyof Rows>(
  section: Section,
  row: Rows[Section] & { id: string },
): PageWord[] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Each section's words take that section's row.
  const read = WORDS[section] as (row: Rows[Section]) => (string | null)[];
  return newWords({ before: [], id: row.id, next: read(row) });
}

/** The words an edit adds to a row others see. Nobody sees an edit to a hidden one. */
export function editedWords<Section extends keyof Rows>(
  section: Section,
  { next, row }: { next: Rows[Section]; row: Rows[Section] & { id: string; isShown: boolean } },
): PageWord[] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Each section's words take that section's row.
  const read = WORDS[section] as (row: Rows[Section]) => (string | null)[];
  return row.isShown ? newWords({ before: read(row), id: row.id, next: read(next) }) : [];
}
