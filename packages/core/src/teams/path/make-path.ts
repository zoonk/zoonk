import { randomUUID } from "node:crypto";
import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { type Adds } from "../access/open-door";
import { notThere, refuse } from "../access/teams-answer";
import { checkThings, checkWho } from "./_utils/check-things";
import { type PathThing, pathThingsSchema, pathTitleSchema } from "./path-contract";
import { sortRows } from "./path-parts";
import { READY_PATHS } from "./ready/ready-paths";

const readyIdSchema = z.enum(READY_PATHS.map(({ id }) => id));

async function readLanguage(db: CompanyDb): Promise<SupportedLocale> {
  const { languages } = foundRow(
    await db.query.teamsCompanies.findFirst({ columns: { languages: true } }),
  );

  const [main] = languages;
  return main && isValidLocale(main) ? main : "en";
}

async function findFreeTitle(db: CompanyDb, title: string): Promise<string> {
  const paths = await db.query.teamsPaths.findMany({
    columns: { title: true },
    where: { title: { like: `${title}%` } },
  });

  const taken = new Set(paths.map((path) => path.title));

  const next = [title, ...paths.map((_, index) => `${title} ${index + 2}`)].find(
    (candidate) => !taken.has(candidate),
  );

  return next ?? title;
}

export async function savePath(
  db: Adds<"teamsPaths">,
  { things, title }: { things: readonly PathThing[]; title: string },
) {
  const rows = sortRows(things.map((thing) => ({ given: [], id: randomUUID(), thing })));

  const [path] = await db
    .insert(tables.teamsPaths)
    .values([{ rows, title }])
    .onConflictDoNothing()
    .returning();

  return path ?? refuse("nameTaken");
}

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
        await checkWho(db, from.things);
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
    const path = await db.query.teamsPaths.findFirst({ where: { id: pathId } });

    if (!path) {
      return notThere();
    }

    if (
      (await db.$count(tables.teamsAssignments, eq(tables.teamsAssignments.pathId, pathId))) > 0
    ) {
      return refuse("given");
    }

    await db.delete(tables.teamsPaths).where(eq(tables.teamsPaths.id, pathId));

    return { aboutId: pathId, after: null, before: { title: path.title }, output: { pathId } };
  },
  tool: false,
});
