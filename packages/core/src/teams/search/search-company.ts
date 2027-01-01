import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import "server-only";
import { type WayTaught } from "../../requirements/course-hours";
import { readOwn } from "../access/run-own-capability";
import { readTeams } from "../access/run-teams-capability";
import { pickFew } from "./search-contract";
import { searchMade } from "./search-made";
import { searchOwn } from "./search-own";
import { searchPeople } from "./search-people";

const NOTHING_MADE = { courses: [], documents: [], laws: [], practices: [], required: [] };

type Found = { id: string; title: string };

type Shown = { picture: LessonIcon | null };

type FoundWork = Found & Shown & { isMade: boolean; workId: string | null };

type FoundCourse = FoundWork & { isReady: boolean; isRequired: boolean };

export type CompanySearch = {
  certificates: (Found & { code: string | null })[];
  courses: FoundCourse[];
  documents: (Found & { isFile: boolean })[];
  people: { id: string; name: string }[];
  practices: FoundWork[];
  /** Its `id` is null while it's one of ours the company hasn't put on its list. */
  required: (Shown & {
    cardId: string | null;
    id: string | null;
    /** Null once it's on the list. */
    taught: WayTaught | null;
    title: string;
  })[];
};

function joinWork<Row extends FoundWork>(mine: readonly Row[], made: readonly Row[]): Row[] {
  const madeIds = new Set(made.map(({ id }) => id));
  const given = mine.filter(({ workId }) => workId !== null);
  const open = mine.filter(({ id, workId }) => workId === null && !madeIds.has(id));
  return pickFew([...given, ...made, ...open]);
}

/**
 * Each kind comes from the read that decides it, and nothing for what they may not see, as if it weren't
 * there. Null for whoever doesn't work there.
 */
export async function searchCompany({
  company,
  search,
}: {
  company: string;
  search: string;
}): Promise<CompanySearch | null> {
  const asked = { company, input: { search } };

  const [own, people, theirs] = await Promise.all([
    readOwn(searchOwn, asked),
    readTeams(searchPeople, asked),
    readTeams(searchMade, asked),
  ]);

  if (own.status !== "ready") {
    return null;
  }

  const made = theirs.status === "ready" ? theirs.data : NOTHING_MADE;
  const { certificates, courses, practices } = own.data;

  return {
    certificates,
    courses: joinWork<FoundCourse>(
      courses.map(({ givenId, isGiven, isRequired, picture, title }) => ({
        id: givenId,
        isMade: false,
        isReady: true,
        isRequired,
        picture,
        title,
        workId: isGiven ? givenId : null,
      })),
      made.courses.map((course) => ({ ...course, isMade: true, workId: null })),
    ),
    documents: made.documents,
    people: people.status === "ready" ? people.data : [],
    practices: joinWork<FoundWork>(
      practices.map(({ picture, situationId, title, workId }) => ({
        id: situationId,
        isMade: false,
        picture,
        title,
        workId,
      })),
      made.practices.map((practice) => ({ ...practice, isMade: true, workId: null })),
    ),
    required: pickFew([
      ...made.required.map((found) => ({ ...found, cardId: null, taught: null })),
      ...made.laws.map((law) => ({ ...law, id: null })),
    ]),
  };
}
