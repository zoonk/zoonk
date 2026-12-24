import "server-only";
import { randomUUID } from "node:crypto";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { checkThings } from "./_utils/check-things";
import { type PathThing, pathThingsSchema, pathTitleSchema } from "./path-contract";
import { sortRows } from "./path-parts";
import { READY_PATHS } from "./ready/ready-paths";

const readyIdSchema = z.enum(READY_PATHS.map(({ id }) => id));

async function readLanguage(db: CompanyDb): Promise<SupportedLocale> {
  const { languages } = await db.teamsCompany.findFirstOrThrow({ select: { languages: true } });
  const [main] = languages;
  return main && isValidLocale(main) ? main : "en";
}

/** "First month at a shop", or the same with a number when the company has one already. */
async function findFreeTitle(db: CompanyDb, title: string): Promise<string> {
  const paths = await db.teamsPath.findMany({
    select: { title: true },
    where: { title: { startsWith: title } },
  });

  const taken = new Set(paths.map((path) => path.title));

  const next = [title, ...paths.map((_, index) => `${title} ${index + 2}`)].find(
    (candidate) => !taken.has(candidate),
  );

  return next ?? title;
}

export async function savePath(
  db: Pick<CompanyDb, "teamsPath">,
  { things, title }: { things: readonly PathThing[]; title: string },
) {
  const rows = sortRows(things.map((thing) => ({ given: [], id: randomUUID(), thing })));

  const [path] = await db.teamsPath.createManyAndReturn({
    data: [{ rows, title }],
    skipDuplicates: true,
  });

  return path ?? refuse("nameTaken");
}

/** A first month of the company's own, from one of ours, from what somebody sent, or from nothing. */
export const makePath = defineTeamsChange({
  input: z.strictObject({
    from: z.discriminatedUnion("kind", [
      z.strictObject({ kind: z.literal("ready"), readyId: readyIdSchema }),
      z.strictObject({ kind: z.literal("rows"), things: pathThingsSchema, title: pathTitleSchema }),
    ]),
  }),
  name: "makePath",
  needs: "writes",
  output: z.object({ pathId: uuidSchema() }),
  reach: "company",
  run: async ({ db, tx, actor: { organizationId } }, { from }) => {
    const make = async () => {
      if (from.kind === "rows") {
        await checkThings({ db, organizationId, tx }, from.things);
        return from;
      }

      const ready = READY_PATHS.find(({ id }) => id === from.readyId);
      const language = await readLanguage(db);
      const words = ready?.words[language === "pt" ? "pt" : "en"] ?? notThere();
      return { things: words.things, title: await findFreeTitle(db, words.title) };
    };

    const { id, title } = await savePath(db, await make());
    return { aboutId: id, after: { title }, before: null, output: { pathId: id } };
  },
  tool: false,
});

/** Only one nobody was given: what people did with one names it. */
export const dropPath = defineTeamsChange({
  input: z.strictObject({ pathId: uuidSchema() }),
  name: "dropPath",
  needs: "writes",
  output: z.object({ pathId: uuidSchema() }),
  reach: "company",
  run: async ({ db }, { pathId }) => {
    const path = await db.teamsPath.findFirst({ where: { id: pathId } });

    if (!path) {
      return notThere();
    }

    if ((await db.teamsAssignment.count({ where: { pathId } })) > 0) {
      return refuse("given");
    }

    await db.teamsPath.deleteMany({ where: { id: pathId } });

    return { aboutId: pathId, after: null, before: { title: path.title }, output: { pathId } };
  },
  tool: false,
});
