import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type ContentWriting, db, matching, tables } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { sumOf } from "@zoonk/utils/number";
import { isUuid } from "@zoonk/utils/uuid";
import { io } from "next/cache";
import { pickContract } from "../../contracts/contract-needs";
import { findPlan, findPlanSize } from "../../contracts/find-plans";
import { SHOWN_CONTRACT_FIELDS } from "../../contracts/shown-contract";
import { readCosts, readSpent } from "../../library/official-units/claim-writing";
import { type StaffSessionRefusal, getStaffSessionUser } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { readSharedLibrary } from "../access/shared-library";
import { getPlanLimit, listMarks } from "../content/content-limits";
import { nameCourse } from "../content/name-course";
import { isSchoolPlanName } from "../plans/school-plan";

/** What the table shows of one. What a run saved for itself can be a whole class. */
const ROW_FIELDS = {
  columns: {
    forecastUsd: true,
    gradeKey: true,
    id: true,
    itemId: true,
    language: true,
    piece: true,
    state: true,
    subjectKey: true,
  },
} as const;

type Row = Pick<ContentWriting, keyof typeof ROW_FIELDS.columns>;

/** What one grade of one subject had written on a plan, in dollars. */
export type ContentCourse = {
  /** Written at the batch price, for about half. Only what nobody needs that week can be. */
  batched: number;
  classesUsd: number;
  items: number;
  key: string;
  lessonsUsd: number;
  name: string;
};

async function readPlaces(itemIds: readonly string[]): Promise<Map<string, string | null>> {
  const items = await readSharedLibrary((client) =>
    client.query.curriculumItems.findMany({
      columns: { id: true },
      where: { id: { in: [...itemIds] } },
      with: { framework: { columns: { place: true } } },
    }),
  );

  return new Map(items.map(({ framework, id }) => [id, framework.place]));
}

async function listBatched(rows: readonly Row[]): Promise<Set<string>> {
  const calls = await db
    .selectDistinct({ contentWritingId: tables.aiCalls.contentWritingId })
    .from(tables.aiCalls)
    .where(
      matching.aiCalls({
        contentWritingId: { in: rows.map(({ id }) => id) },
        serviceTier: "batch",
      }),
    );

  return new Set(calls.flatMap(({ contentWritingId }) => contentWritingId ?? []));
}

/** Lessons that are in no course. */
const SINGLE_LESSONS: Partial<Record<Row["piece"], string>> = {
  ownLesson: ", from teachers' files",
  topicLesson: ", topics of teachers' files",
};

function toCourses({
  batched,
  costs,
  places,
  rows,
}: {
  batched: ReadonlySet<string>;
  costs: ReadonlyMap<string, number>;
  places: ReadonlyMap<string, string | null>;
  rows: readonly Row[];
}): ContentCourse[] {
  const byCourse = Map.groupBy(rows, ({ gradeKey, itemId, language, piece, subjectKey }) =>
    [
      SINGLE_LESSONS[piece] ? piece : (places.get(itemId) ?? ""),
      gradeKey,
      subjectKey,
      language,
    ].join(":"),
  );

  const sumPiece = (own: readonly Row[], piece: Row["piece"]) =>
    sumOf(own.filter((row) => row.piece === piece).map(({ id }) => costs.get(id) ?? 0));

  return [...byCourse].flatMap(([key, own]) => {
    const [first] = own;

    if (!first) {
      return [];
    }

    const { grade, subject } = nameCourse({
      gradeKey: first.gradeKey,
      language: "en",
      placeCode: places.get(first.itemId) ?? null,
      subjectKey: first.subjectKey,
    });

    return [
      {
        batched: own.filter(({ id }) => batched.has(id)).length,
        classesUsd: sumPiece(own, "classPlan") + sumPiece(own, "writingTask"),
        items: new Set(own.map(({ itemId }) => itemId)).size,
        key,
        lessonsUsd: sumOf(
          (["languageLesson", "lessons", "levelTest", "ownLesson", "topicLesson"] as const).map(
            (piece) => sumPiece(own, piece),
          ),
        ),
        name: `${subject}, ${grade}${SINGLE_LESSONS[first.piece] ?? ""}`,
      },
    ];
  });
}

/** What our AI wrote on a customer's contract, beside what's usual, or the most a trial may. Null with no contract now. */
export async function getContentUse(id: string) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready" || !isUuid(id)) {
    return null;
  }

  const [school, contracts] = await Promise.all([
    db.query.schools.findFirst({ columns: { parentId: true }, where: { id } }),
    db.query.organizationContracts.findMany({
      ...SHOWN_CONTRACT_FIELDS,
      where: { organizationId: id, product: "schools" },
    }),
  ]);

  await io();
  const now = new Date();
  const holder = { id, lenderId: school?.parentId ?? null };
  const contract = pickContract(contracts, await findPlan({ holder, now, product: "schools" }));

  const { plan: name } = contract?.subscription ?? {};

  if (!contract?.subscriptionId || !name || !isSchoolPlanName(name)) {
    return null;
  }

  const { subscriptionId } = contract;
  const isTrial = contract.price === null;
  const { contentUsd, students } = await findPlanSize(subscriptionId);

  const terms = { cardMonth: null, contentUsd, isTrial, name, students, subscriptionId };
  const [usual] = listMarks({ now, terms });
  // A plan that's paid stops only where nothing honest gets, so what's usual says more.
  const limit = isTrial || !usual ? getPlanLimit({ now, terms }) : usual;

  const [rows, spentUsd] = await Promise.all([
    db.query.contentWritings.findMany({
      ...ROW_FIELDS,
      orderBy: { createdAt: "asc" },
      where: { subscriptionId },
    }),
    readSpent(limit),
  ]);

  const [batched, costs, places] = await Promise.all([
    listBatched(rows),
    readCosts(rows),
    readPlaces(rows.map(({ itemId }) => itemId)),
  ]);

  return {
    contractId: contract.id,
    courses: toCourses({ batched, costs, places, rows }),
    isTrial,
    limitUsd: limit.limitUsd,
    spentUsd,
  };
}

const MOST_USD = 100_000;

/** The most a trial may have, or when we hear of a plan that's paid. Null goes back to the usual amount. */
export async function changeContentLimit({
  approval,
  contractId,
  usd,
}: {
  approval?: PasskeyAssertion;
  contractId: string;
  usd: number | null;
}): Promise<StaffSessionRefusal | StaffWriteHold | { status: "done" | "invalid" | "notFound" }> {
  const isAmount = usd === null || (Number.isInteger(usd) && usd >= 0 && usd <= MOST_USD);

  if (!isUuid(contractId) || !isAmount) {
    return { status: "invalid" };
  }

  // It's how much of our own money a plan may spend, so it's signed like the plan was.
  const gate = await approveStaffWrite({
    approval,
    write: { contractId, kind: "changeContentLimit", usd },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const count =
    (
      await db
        .update(tables.organizationContracts)
        .set({ contentUsd: usd })
        .where(matching.organizationContracts({ id: contractId, product: "schools" }))
    ).rowCount ?? 0;

  logInfo(
    JSON.stringify({ contractId, event: "staff.content-limit-changed", staffId: gate.userId, usd }),
  );

  return { status: count === 1 ? "done" : "notFound" };
}
