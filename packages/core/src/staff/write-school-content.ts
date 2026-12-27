import "server-only";
import {
  type WantedItem,
  type WritingKey,
  claimWriting,
  forecastItems,
  getPot,
  readSpent,
} from "../library/official-units/claim-writing";
import { readSharedLibrary } from "../schools/access/shared-library";
import { readContentState } from "../schools/content/content-state";
import { listGradeItems } from "../schools/library/shared-items";
import { findPlace } from "../schools/places/find-place";
import { getTeachingLanguage } from "../schools/teaching/teaching-days";
import { pickStageToWrite } from "../schools/work/old-enough";
import { getRepairActor } from "./_utils/repair-actor";

/** A month's, for everything our team has written ahead. */
const MONTH_USD = 50;
/** One unit, as a class gets it. */
const UNIT_ITEMS = 5;
const MINUTES = 50;

export type SchoolContentRequest = {
  /** The publisher's id of the curriculum, as the list of loaded ones names it. */
  curriculum: string;
  /** The first code to write. Without one, the first nobody has written. */
  from: string | null;
  grade: string;
  subject: string;
};

type Asked = { code: string | null; isWritten: boolean; title: string };

type SchoolContentWriting =
  | { forecastUsd: number; items: Asked[]; leftUsd: number; status: "preview" }
  | { runs: WritingKey[]; status: "start" }
  | { message: string; status: "full" | "notFound" }
  | { status: "forbidden" | "missingScope" | "unauthorized" };

async function findUnit({ curriculum, from, grade, subject }: SchoolContentRequest) {
  const framework = await readSharedLibrary((db) =>
    db.query.curriculumFrameworks
      .findFirst({ columns: { language: true, place: true }, where: { publisherId: curriculum } })
      .then((row) => row ?? null),
  );

  const items = await listGradeItems({ curriculum, gradeKey: grade, subjectKey: subject });

  const age = framework?.place
    ? findPlace({ code: framework.place })
        .stages.flatMap(({ grades }) => grades)
        .find(({ key }) => key === grade)?.age
    : undefined;

  const language = framework ? getTeachingLanguage([framework.language]) : "";
  const stage = age === undefined ? undefined : pickStageToWrite({ age, language });

  if (!framework || items.length === 0 || stage === undefined) {
    return null;
  }

  const itemIds = items.map(({ id }) => id);
  const state = await readContentState({ itemIds, language, stage });

  /** What nobody has of one. Something to write is only for what's about writing. */
  const listOpen = ({ id, isWriting }: Pick<(typeof items)[number], "id" | "isWriting">) => {
    const pieces = [
      "classPlan",
      "lessons",
      ...(isWriting && stage !== "firstReaders" ? ["writingTask" as const] : []),
    ] as const;

    return pieces.filter((piece) => state.get(id)?.[piece] === "none");
  };

  const start = items.findIndex((item) => (from ? item.code === from : listOpen(item).length > 0));
  const unit = start === -1 ? [] : items.slice(start, start + UNIT_ITEMS);

  const wanted = unit.flatMap((item): WantedItem[] => {
    const pieces = listOpen(item);

    return pieces.length > 0
      ? [
          {
            gradeKey: grade,
            itemId: item.id,
            language,
            minutes: MINUTES,
            pieces,
            stage,
            subjectKey: subject,
          },
        ]
      : [];
  });

  return {
    items: unit.map((item) => ({
      code: item.code,
      isWritten: listOpen(item).length === 0,
      title: item.title,
    })),
    wanted,
  };
}

/** One unit for a school we want to show, on our own money. It says what it would cost before it writes. */
export async function requestSchoolContent({
  apply,
  now,
  ...target
}: SchoolContentRequest & { apply: boolean; now: Date }): Promise<SchoolContentWriting> {
  const { actor, audit } = await getRepairActor({
    apply,
    event: "staff.write-school-content",
    target,
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const unit = await findUnit(target);

  if (!unit) {
    audit({ status: "notFound" });

    return {
      message:
        "No curriculum of ours has that grade and subject, or nobody writes for that age yet.",
      status: "notFound",
    };
  }

  const pot = getPot({ limitUsd: MONTH_USD, now, payer: "zoonk" });

  if (!apply) {
    audit({ status: "preview" });

    return {
      forecastUsd: forecastItems(unit.wanted),
      items: unit.items,
      leftUsd: Math.max(0, MONTH_USD - (await readSpent(pot))),
      status: "preview",
    };
  }

  const claim = await claimWriting({
    canWait: false,
    items: unit.wanted,
    payment: { limits: [pot], organizationId: null, payer: "zoonk", subscriptionId: null },
  });

  audit({ status: claim.status });

  return claim.status === "full"
    ? { message: "That would go past this month's limit for our own writing.", status: "full" }
    : { runs: claim.status === "claimed" ? claim.runs : [], status: "start" };
}
