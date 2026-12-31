"use server";

import { getVisit } from "@/lib/visit";
import { changeTeams, readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { listDocuments } from "@zoonk/core/teams/documents/list-documents";
import { searchLibrary } from "@zoonk/core/teams/library/search-library";
import { type Sorted, sortNeed } from "@zoonk/core/teams/trainings/sort-need";
import { startCourse } from "@zoonk/core/teams/trainings/start-course";
import { toTitle } from "@zoonk/core/teams/try/tried";
import { safeAsync } from "@zoonk/utils/error";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { searchByWords } from "@zoonk/utils/word-search";
import { z } from "zod";
import { INVALID } from "./change-for";

const MAX_TITLE = 80;

const needSchema = z.object({
  documentIds: startCourse.input.shape.documentIds,
  requestId: startCourse.input.shape.requestId,
  words: z.string().trim(),
});

/** The course they saw for the same sentence before they had a company, so nobody reads it twice. */
async function findPlanned(words: string): Promise<{ title: string; words: string } | null> {
  const visit = await getVisit();

  if (visit?.tried.kind !== "plan" || visit.need !== words || visit.tried.lessons.length === 0) {
    return null;
  }

  const { lessons, title } = visit.tried;
  return { title, words: [words, ...lessons.map((lesson) => `- ${lesson}`)].join("\n") };
}

/** A document says enough by itself: the course is called what it is until somebody names it. */
async function nameAfterDocument(company: string, documentId?: string): Promise<string | null> {
  const documents = await readTeams(listDocuments, { company, input: {} });
  const found = documents.status === "ready" && documents.data.find(({ id }) => id === documentId);
  return found ? found.title.replace(/\.[a-z0-9]{2,5}$/iu, "").slice(0, MAX_TITLE) : null;
}

/** Its lessons are named for free, and `writeCourseAction` is the press that spends. */
export async function askForCourseAction(
  company: Unchecked<string>,
  sent: Unchecked<z.input<typeof needSchema>>,
): Promise<TeamsAnswer<{ sorted: Sorted | null; trainingId: string }>> {
  const { data: need } = needSchema.safeParse(sent);

  if (!need || typeof company !== "string") {
    return INVALID;
  }

  const { documentIds, requestId, words } = need;
  const planned = words ? await findPlanned(words) : null;

  // Its lessons are named all the same when nothing could say what else the sentence is.
  const { data: sorted } =
    words && !planned
      ? await safeAsync(() =>
          sortNeed({ company, input: { hasDocuments: documentIds.length > 0, words } }),
        )
      : { data: null };

  if (sorted && sorted.status !== "ready") {
    return sorted;
  }

  const title =
    planned?.title ??
    sorted?.data.title ??
    (await nameAfterDocument(company, documentIds[0])) ??
    toTitle(words);

  const started = await changeTeams(startCourse, {
    company,
    input: { documentIds, requestId, title, words: planned?.words ?? words },
  });

  return started.status === "ready"
    ? { data: { sorted: sorted?.data ?? null, ...started.data }, status: "ready" }
    : started;
}

const subjectSchema = z.object({
  name: startCourse.input.shape.title,
  requestId: startCourse.input.shape.requestId,
});

/** A subject on our shelves: the course we have on it, or a new one with its lessons named. */
export async function openSubjectAction(
  company: Unchecked<string>,
  sent: Unchecked<z.input<typeof subjectSchema>>,
): Promise<TeamsAnswer<{ chapterId: string } | { trainingId: string }>> {
  const { data: subject } = subjectSchema.safeParse(sent);

  if (!subject || typeof company !== "string") {
    return INVALID;
  }

  const { name, requestId } = subject;
  const library = await readTeams(searchLibrary, { company, input: { words: name } });

  const [course] =
    library.status === "ready"
      ? searchByWords(library.data.courses, { search: name, toText: ({ title }) => title })
      : [];

  return course
    ? { data: { chapterId: course.chapterId }, status: "ready" }
    : changeTeams(startCourse, {
        company,
        input: { documentIds: [], requestId, title: name, words: name },
      });
}
