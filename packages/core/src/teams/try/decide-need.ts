import "server-only";
import { sortTeamNeed } from "@zoonk/ai/tasks/teams/sort-team-need";
import { db } from "@zoonk/db";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { logWarning } from "@zoonk/utils/logger";
import { CONTACT } from "../../brands/pages/ticket-subjects";
import { READY_SITUATIONS, getReadyPage } from "../../practice/ready/ready-situations";
import { findOurCompany } from "../our-company";
import { findLibraryChapters } from "../trainings/find-library-chapters";
import { type VisitorPlace, listLawsIn, matchNeed } from "./match-need";
import { type Tried, toNeed, toTitle } from "./tried";
import { claimVisit } from "./visitor-budget";

type Asked = { locale: SupportedLocale; need: string; place: VisitorPlace };

function toPlan(need: string): Tried {
  return { kind: "plan", lessons: [], title: toTitle(need) };
}

/** Once a day's money is used up, chapters whose words match stand in for whoever would have read the sentence. */
async function decideByWords({ locale, need }: Asked): Promise<Tried> {
  const [chapter] = await findLibraryChapters({ language: locale, words: need });
  const isAboutIt = chapter && toTitle(chapter.title).toLowerCase().includes(need.toLowerCase());

  return isAboutIt
    ? {
        chapterIds: [chapter.id],
        courseId: chapter.course.id,
        kind: "library",
        title: toTitle(chapter.title),
      }
    : toPlan(need);
}

async function decideWithModel(asked: Asked): Promise<Tried> {
  const { locale, need, place } = asked;
  const chapters = await findLibraryChapters({ language: locale, words: need });
  const laws = listLawsIn({ locale, place });

  const { data } = await sortTeamNeed({
    chapters: chapters.map(({ course, lessons, title }) => ({
      course: course.title,
      lessons: lessons.map((lesson) => lesson.title),
      title,
    })),
    conversations: READY_SITUATIONS.map((ready) => {
      const { page } = getReadyPage(ready, locale);
      return `${page.title}. ${page.story}`;
    }),
    language: locale,
    laws: laws.map(({ title }) => title),
    need,
  });

  const picked = data.chapters.flatMap((index) => chapters[index] ?? []);
  const [first] = picked;
  const law = data.law === null ? undefined : laws[data.law];
  const ready = data.conversation === null ? undefined : READY_SITUATIONS[data.conversation];
  const title = toTitle(data.title);

  if (data.way === "law" && law) {
    return { cardId: law.cardId, kind: "law" };
  }

  if (data.way === "conversation" && ready) {
    return { kind: "practice", readyId: ready.id };
  }

  if (data.way === "language" && data.language) {
    return { kind: "language", language: data.language };
  }

  if (data.way === "library" && first) {
    return {
      chapterIds: picked.filter(({ course }) => course.id === first.course.id).map(({ id }) => id),
      courseId: first.course.id,
      kind: "library",
      title,
    };
  }

  return { kind: "plan", lessons: data.lessons.map((lesson) => toTitle(lesson)), title };
}

async function mayAskModel(): Promise<boolean> {
  const organizationId = await findOurCompany();

  return (
    organizationId !== null &&
    db.transaction((tx) => claimVisit(tx, { now: new Date(), organizationId, what: "sentence" }))
  );
}

/**
 * By the sentence's own words when they already say it, and by one small model call when they don't. A day
 * with no money left and a call that fails both still open something.
 */
export async function decideNeed({ need: typed, ...asked }: Asked): Promise<Tried | null> {
  const need = toNeed(typed);

  // A link or an email alone says nothing of what a team needs.
  if (!/\p{L}/u.test(need.replaceAll(CONTACT, " "))) {
    return null;
  }

  const matched = matchNeed({ ...asked, need });

  if (matched) {
    return matched;
  }

  const { data, error } = await safeAsync(async () =>
    (await mayAskModel()) ? decideWithModel({ ...asked, need }) : null,
  );

  if (error) {
    logWarning("A visitor's sentence couldn't be read:", withoutPayload(error));
  }

  return data ?? decideByWords({ ...asked, need });
}
