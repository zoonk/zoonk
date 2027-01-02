import "server-only";
import { db } from "@zoonk/db";
import { type LessonIcon } from "../../../library/icons/lesson-icon-contract";
import { type CompanyDb } from "../../access/company-db";
import { countInTeams } from "../../ai/count-teams";
import { byName } from "../../people/_utils/by-name";
import { readPictures } from "../../pictures/read-pictures";
import { type ProposalPayload, type ProposedTo } from "../proposal-contract";

export async function readTo(
  client: CompanyDb,
  { organizationId, to }: { organizationId: string; to: ProposedTo },
) {
  const [groups, people] = await Promise.all([
    to.kind === "teams"
      ? client.query.teamsGroups.findMany({
          columns: { id: true, name: true },
          where: { id: { in: [...to.groupIds] } },
        })
      : null,
    countInTeams(db, { groupIds: to.kind === "teams" ? to.groupIds : null, organizationId }),
  ]);

  return { groups: groups?.toSorted(byName) ?? null, people };
}

async function findThing(
  client: CompanyDb,
  { id, kind }: { id: string; kind: "situation" | "training" },
) {
  return kind === "training"
    ? client.query.teamsTrainings.findFirst({ where: { id } })
    : client.query.teamsSituations.findFirst({ where: { id } });
}

export async function readTitle(
  client: CompanyDb,
  about: { id: string; kind: "situation" | "training" },
): Promise<string | null> {
  const found = await findThing(client, about);
  return found?.title ?? null;
}

/** The name of what people get, and its picture when it's there already. */
export async function readGiven(
  client: CompanyDb,
  what: NonNullable<ProposalPayload["give"]>["what"],
): Promise<{ picture: LessonIcon | null; thing: string | null }> {
  if (what.kind === "newCourse") {
    return { picture: null, thing: null };
  }

  if (what.kind !== "situation" && what.kind !== "training") {
    return { picture: null, thing: what.kind === "language" ? what.language : what.words };
  }

  const found = await findThing(
    client,
    what.kind === "training"
      ? { id: what.trainingId, kind: "training" }
      : { id: what.situationId, kind: "situation" },
  );

  const pictureOf = await readPictures([found]);
  return { picture: pictureOf(found), thing: found?.title ?? null };
}
