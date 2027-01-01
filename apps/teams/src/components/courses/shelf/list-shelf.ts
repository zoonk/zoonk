import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type listDocuments } from "@zoonk/core/teams/documents/list-documents";
import { type listPaths } from "@zoonk/core/teams/path/see-paths";
import { type listProposals } from "@zoonk/core/teams/proposals/see-proposals";
import { type listGoing } from "@zoonk/core/teams/trainings/list-going";
import { type listTrainings } from "@zoonk/core/teams/trainings/list-trainings";
import { type z } from "zod";

export type Going = z.output<typeof listGoing.output>;
export type Trainings = z.output<typeof listTrainings.output>;
export type Proposals = z.output<typeof listProposals.output>;
export type Paths = z.output<typeof listPaths.output>;
export type Documents = z.output<typeof listDocuments.output>;

/** What stands under a cover: one of these, and never two. */
export type Under =
  | { done: number; dueOn: Date | null; kind: "people"; people: number; started: number }
  | { faces: readonly { id: string; name: string }[]; kind: "faces"; people: number }
  | { count: number; kind: "lessons" }
  | { kind: "anyone" | "inPerson" | "making" | "needsRules" }
  | null;

export type OnShelf = {
  chip: "changed" | "draft" | "suggested" | null;
  id: string;
  isRequired: boolean;
  kind: "month" | "proposal" | "training";
  picture: LessonIcon | null;
  title: string;
  under: Under;
};

type Training = Trainings[number];

function toUnder(
  { isInPerson, isOpen, isOurs, open }: Pick<Training, "isInPerson" | "isOpen" | "isOurs" | "open">,
  going: Going["courses"][number] | undefined,
): Under {
  if (isOurs && open > 0) {
    return { kind: "needsRules" };
  }

  if (going && going.people > 0) {
    const { done, dueOn, people, started } = going;
    return { done, dueOn, kind: "people", people, started };
  }

  return (isInPerson && { kind: "inPerson" }) || (isOpen && { kind: "anyone" }) || null;
}

function toCover(training: Training, going: Going["courses"][number] | undefined): OnShelf {
  const { id, isOurs, isRequired, isUnchecked, lessons, open, picture, state, title, writing } =
    training;

  const isDraft = state === "draft" && !isOurs;
  const isChanged = state === "ready" && !isOurs && (open > 0 || (isUnchecked && !writing));
  const counted: Under = lessons > 0 ? { count: lessons, kind: "lessons" } : null;
  const draftedUnder: Under = writing ? { kind: "making" } : counted;

  return {
    chip: (isDraft && "draft") || (isChanged && "changed") || null,
    id,
    isRequired,
    kind: "training",
    picture,
    title,
    under: isDraft ? draftedUnder : toUnder(training, going),
  };
}

function toDay({ under }: OnShelf): number {
  return under?.kind === "people" && under.dueOn && under.done < under.people
    ? under.dueOn.getTime()
    : Number.MAX_SAFE_INTEGER;
}

const PLACES = { changed: 1, draft: 0, suggested: 0 } as const;
const LAST = 2;

/** What waits for a person comes first, then the nearest day, then the rest by name. */
export function byNextDay(a: OnShelf, b: OnShelf): number {
  const toPlace = ({ chip, under }: OnShelf) =>
    (chip && PLACES[chip]) ?? (under?.kind === "needsRules" ? PLACES.changed : LAST);

  return toPlace(a) - toPlace(b) || toDay(a) - toDay(b) || byName(a, b);
}

export function byName(a: OnShelf, b: OnShelf): number {
  return a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
}

/** Whoever leads people and writes nothing sees what theirs have, and nothing of how it's made. */
export function listShelf({
  going,
  paths,
  proposals,
  trainings,
}: {
  going: Going | null;
  /** First months, for whoever writes them and leads nobody. */
  paths: Paths;
  proposals: Proposals;
  trainings: Trainings | null;
}): OnShelf[] {
  const months =
    going?.months ?? paths.map(({ id, title }) => ({ faces: [], id, people: 0, title }));

  const goingOf = new Map(going?.courses.map((course) => [course.id, course]));

  const courses = trainings
    ? trainings.map((training) => toCover(training, goingOf.get(training.id)))
    : (going?.courses ?? [])
        .filter(({ people }) => people > 0)
        .map((course): OnShelf => ({
          chip: null,
          id: course.id,
          isRequired: course.isRequired,
          kind: "training",
          picture: course.picture,
          title: course.title,
          under: toUnder({ isInPerson: false, isOpen: false, isOurs: false, open: 0 }, course),
        }));

  return [
    // One that only gives or says something has no course of its own, and waits on Home.
    ...proposals.flatMap(({ id, title }): OnShelf[] =>
      title === null
        ? []
        : [
            {
              chip: "suggested",
              id,
              isRequired: false,
              kind: "proposal",
              picture: null,
              title,
              under: null,
            },
          ],
    ),
    ...courses,
    ...months.map(({ faces, id, people, title }): OnShelf => ({
      chip: null,
      id,
      isRequired: false,
      kind: "month",
      picture: null,
      title,
      under: people > 0 ? { faces, kind: "faces", people } : null,
    })),
  ].toSorted(byNextDay);
}
