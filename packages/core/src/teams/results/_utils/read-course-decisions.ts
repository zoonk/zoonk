import "server-only";
import { type TeamsTraining, asc } from "@zoonk/db";
import { findLawCard } from "../../../requirements/requirements";
import { type PeopleDb } from "../../access/company-db";
import { type TeamsActor, holdsNeed } from "../../access/teams-actor";
import { type FindPicture, readPictures } from "../../pictures/read-pictures";
import { listLate, listMissingNeeds } from "../../required/company-part";
import { listBlankCourses } from "../../trainings/list-blank-courses";
import { type DecisionOf } from "../decision-contract";

type HomeTraining = Pick<
  TeamsTraining,
  "askKeeperOn" | "cardId" | "createdAt" | "iconId" | "id" | "keeperId" | "state" | "title"
> &
  Parameters<typeof listLate>[1] & {
    editions: readonly { courseId: string }[];
    keeper: { name: string } | null;
  };

type CourseDecision = DecisionOf<"draft" | "stillRight" | "yourPart">;

function toCourseDecision(
  training: HomeTraining,
  { blank, pictureOf, today }: { blank: ReadonlySet<string>; pictureOf: FindPicture; today: Date },
): CourseDecision[] {
  const { askKeeperOn, cardId, createdAt: since, editions, id, keeper, state, title } = training;
  const card = cardId && editions.length === 0 ? findLawCard(cardId) : null;
  const about = { id, picture: pictureOf(training), title };

  if (state === "draft") {
    if (editions.some(({ courseId }) => blank.has(courseId))) {
      return [];
    }

    return card
      ? [{ ...about, kind: "yourPart", left: listMissingNeeds(card, training).length }]
      : [{ ...about, kind: "draft", since }];
  }

  const late = card ? listLate(card, training).length : 0;

  if (late > 0) {
    return [{ ...about, kind: "yourPart", left: late }];
  }

  return askKeeperOn && askKeeperOn <= today
    ? [{ ...about, keeper: keeper?.name ?? null, kind: "stillRight" }]
    : [];
}

/** Whoever keeps a course right is asked about it, and whoever writes has what isn't ready too. */
function isTheirs(
  { kind }: CourseDecision,
  { keeperId, personId, role }: Pick<TeamsActor, "personId" | "role"> & { keeperId: string | null },
): boolean {
  if (holdsNeed({ leads: [], role }, "runs")) {
    return true;
  }

  return kind === "stillRight"
    ? keeperId === personId
    : kind === "draft" && holdsNeed({ leads: [], role }, "writes");
}

/** What somebody has to say about courses: whether one is ready, still right, or missing their own part. */
export async function readCourseDecisions(
  { actor, db }: { actor: TeamsActor; db: PeopleDb },
  today: Date,
): Promise<CourseDecision[]> {
  const trainings = await db.query.teamsTrainings.findMany({
    orderBy: (row) => [asc(row.title), asc(row.id)],
    where: {
      OR: [
        { state: "draft" },
        { OR: [{ askKeeperOn: { lte: today } }, { cardId: { isNotNull: true } }], state: "ready" },
      ],
    },
    with: {
      editions: { columns: { courseId: true, id: true } },
      keeper: { columns: { id: true, name: true } },
    },
  });

  const [blank, pictureOf] = await Promise.all([
    listBlankCourses(trainings.flatMap(({ editions }) => editions.map((one) => one.courseId))),
    readPictures(trainings),
  ]);

  return trainings.flatMap((training) =>
    toCourseDecision(training, { blank, pictureOf, today }).filter((decision) =>
      isTheirs(decision, { ...actor, keeperId: training.keeperId }),
    ),
  );
}
