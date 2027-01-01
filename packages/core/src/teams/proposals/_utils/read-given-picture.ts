import "server-only";
import { type LessonIcon } from "../../../library/icons/lesson-icon-contract";
import { type CompanyDb } from "../../access/company-db";
import { readPictures } from "../../pictures/read-pictures";
import { type Proposal } from "../find-proposal";

/** The cover of a course or a practice an AI asks to give. Null for anything else, which has none. */
export async function readGivenPicture(
  client: CompanyDb,
  what: NonNullable<Proposal["payload"]["give"]>["what"],
): Promise<LessonIcon | null> {
  const found =
    (what.kind === "training" &&
      (await client.query.teamsTrainings.findFirst({ where: { id: what.trainingId } }))) ||
    (what.kind === "situation" &&
      (await client.query.teamsSituations.findFirst({ where: { id: what.situationId } }))) ||
    null;

  const pictureOf = await readPictures([found]);
  return pictureOf(found);
}
