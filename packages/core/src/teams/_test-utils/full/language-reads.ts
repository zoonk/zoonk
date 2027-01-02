import { eq, foundRow, tables } from "@zoonk/db";
import { addInAnother } from "../../languages/add-words-language";
import { readCompanyWords } from "../../required/company-part";
import { keepText } from "../../work/texts";
import { type TeamsWorld } from "../teams-world";
import { type FullRead } from "./full-read";
import { fillLaw } from "./law-reads";

const SPANISH = {
  language: "es",
  title: "Nuestra política",
  words: "Cuéntaselo a alguien.",
} as const;

/** Nina reads Spanish, and what her company wrote about a law's course is in English. */
async function readInSpanish(world: TeamsWorld): Promise<string> {
  const trainingId = await fillLaw(world);

  await world.db
    .update(tables.teamsPeople)
    .set({ language: "es" })
    .where(eq(tables.teamsPeople.id, world.people.nina.id));

  return trainingId;
}

async function writeInSpanish(world: TeamsWorld): Promise<{ workId: string }> {
  const { db, people } = world;
  const id = await readInSpanish(world);
  const training = foundRow(await db.query.teamsTrainings.findFirst({ where: { id } }));

  const companyFacts = addInAnother(training, {
    language: "es",
    said: {
      policy: {
        hash: await keepText(db, { ...SPANISH, kind: "policy" }),
        of: training.policyHash ?? "",
      },
      words: {
        of: readCompanyWords(training)?.hash ?? "",
        words: { reportingChannel: "gente@finch.example" },
      },
    },
  });

  await db
    .update(tables.teamsTrainings)
    .set({ companyFacts })
    .where(eq(tables.teamsTrainings.id, id));

  const work = await db.query.teamsWorks.findFirst({
    where: { personId: people.nina.id, trainingId: id },
  });

  return { workId: foundRow(work).id };
}

/** Marcus reads it too, and kept his photo. */
async function readBothInSpanish(world: TeamsWorld): Promise<Record<string, never>> {
  const { db, people } = world;
  const trainingId = await readInSpanish(world);
  const { assignmentId } = foundRow(await db.query.teamsWorks.findFirst({ where: { trainingId } }));

  await db
    .update(tables.teamsPeople)
    .set({ language: "es" })
    .where(eq(tables.teamsPeople.id, people.marcus.id));

  await db
    .insert(tables.teamsWorks)
    .values({ assignmentId, kind: "training", personId: people.marcus.id, trainingId });

  return {};
}

const aboutIt: FullRead = {
  input: (world) => readInSpanish(world).then((trainingId) => ({ trainingId })),
  isOwnWorld: true,
};

export const LANGUAGE_READS: Partial<Record<string, readonly FullRead[]>> = {
  previewGiving: [
    {
      input: (world) =>
        readInSpanish(world).then((trainingId) => ({
          to: { kind: "everyone" },
          what: { kind: "training", trainingId },
        })),
      isOwnWorld: true,
    },
  ],
  readRequired: [aboutIt],
  seeCompanyWords: [{ as: "nina", input: writeInSpanish, isOwnWorld: true }],
  seeHome: [{ input: readBothInSpanish, isOwnWorld: true }],
  seeModelText: [aboutIt],
  seeWhatsLeft: [{ as: "nina", input: writeInSpanish, isOwnWorld: true }],
};
