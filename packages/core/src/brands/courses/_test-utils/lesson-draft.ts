import { type JsonObject } from "@zoonk/utils/json";
import { signInAs } from "../../../_test-utils/brand-member";
import { type CompanyWorld, companyWorld } from "../../../_test-utils/company-world";
import { undoBrandChanges } from "../../changes/publish-brand-changes";
import { type BrandLessonDetail, type LessonScreen, getBrandLesson } from "../get-brand-lesson";
import { type LessonDraft } from "../lesson-draft-contract";
import { publishLesson } from "../publish-lesson";

type Place = { lessonId: string; organizationId: string };
type Entry = LessonDraft["screens"]["list"][number];
type Added = Extract<Entry, { key: string }>;

export async function ownWorld() {
  const world = await companyWorld();
  await signInAs(world.owner);
  return world;
}

export function undo({ organizationId }: CompanyWorld, answer: object) {
  const batchId = "batchId" in answer ? answer.batchId : null;
  return undoBrandChanges({ input: { batchId }, organizationId });
}

export async function readLesson(place: Place): Promise<BrandLessonDetail> {
  const answer = await getBrandLesson(place);

  if (answer.status !== "ready") {
    throw new Error(`Expected the lesson, got ${answer.status}`);
  }

  return answer.lesson;
}

/** A screen as someone saw it, with `content` written over it. */
export function edited(screen: LessonScreen, content: JsonObject): Entry {
  const pictureId = screen.picture?.id ?? null;

  return {
    edit: { content, pictureId, was: { content: screen.content, pictureId } },
    id: screen.key,
  };
}

export function keep({ key }: LessonScreen): Entry {
  return { id: key };
}

export function option(id: string, isCorrect = false) {
  return { id, isCorrect, reason: `Why ${id} is ${isCorrect ? "right" : "wrong"}.`, text: id };
}

/** A new question, as the editor sends one. */
export function question(ids: readonly string[], right: string): Added {
  return {
    content: {
      basis: null,
      options: ids.map((id) => option(id, id === right)),
      question: "Which bag fits a jacket?",
    },
    key: crypto.randomUUID(),
    kind: "check",
    pictureId: null,
  };
}

/** All someone saw of a screen, as the editor sends one they delete. */
function seen({ beside, content, picture, savedAnswers }: LessonScreen) {
  return { answers: ownAnswers(savedAnswers), beside, content, pictureId: picture?.id ?? null };
}

function ownAnswers(saved: LessonScreen["savedAnswers"]) {
  return saved.flatMap(({ asked, isOwn, text }) => (isOwn ? [{ asked, text }] : []));
}

/** An explanation someone adds, as the editor sends one. */
export function explanation(title: string): Added {
  return {
    content: { text: "Leave ten liters.", title },
    key: crypto.randomUUID(),
    kind: "explanation",
    pictureId: null,
  };
}

/** Sends what someone wrote over `lesson`, the screens they left out as deleted. */
export function press({
  lesson,
  list = lesson.screens.map((screen) => keep(screen)),
  organizationId,
  ...draft
}: { lesson: BrandLessonDetail; list?: Entry[]; organizationId: string } & Partial<
  Omit<LessonDraft, "screens">
>) {
  const left = new Set(list.flatMap((entry) => ("id" in entry ? [entry.id] : [])));

  return publishLesson({
    input: {
      lessonId: lesson.id,
      requestKey: crypto.randomUUID(),
      ...draft,
      screens: {
        deleted: lesson.screens
          .filter((screen) => !left.has(screen.key))
          .map((screen) => ({ id: screen.key, was: seen(screen) })),
        list,
        seen: lesson.screens.map((screen) => screen.key),
      },
    } satisfies LessonDraft,
    organizationId,
  });
}
