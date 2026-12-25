import { type Prisma } from "./generated/prisma/client";
import { databaseSchema } from "./schema";

type Models = Prisma.TypeMap["model"];

/** A person's own, hung from their account: nothing a company reads may name one. */
export const TEAMS_OWN_MODELS = [
  "PracticeLine",
  "PracticeRun",
  "TeamsOwnAnswer",
  "TeamsOwnPart",
  "TeamsSavedLesson",
] as const;

export type TeamsOwnModel = (typeof TEAMS_OWN_MODELS)[number];
export type TeamsCompanyModel = Exclude<Extract<keyof Models, `Teams${string}`>, TeamsOwnModel>;
export type TeamsModel = TeamsCompanyModel | TeamsOwnModel;

const ownNames: ReadonlySet<string> = new Set(TEAMS_OWN_MODELS);

function isTeamsOwnModel(name: string): name is TeamsOwnModel {
  return ownNames.has(name);
}

export function isTeamsCompanyModel(name: string): name is TeamsCompanyModel {
  return name.startsWith("Teams") && !isTeamsOwnModel(name);
}

export const TEAMS_COMPANY_MODELS: readonly TeamsCompanyModel[] = databaseSchema.models
  .map(({ name }) => name)
  .filter((name) => isTeamsCompanyModel(name));

type Operation<Model extends TeamsModel> = Models[Model]["operations"];
type Data<Args> = Args extends { data: infer Sent } ? Sent : never;

export type TeamsRow<Model extends TeamsModel> = Models[Model]["payload"]["scalars"];
export type TeamsColumn<Model extends TeamsModel> = Extract<keyof TeamsRow<Model>, string>;

export type TeamsWhere<Model extends TeamsModel> = NonNullable<
  Operation<Model>["updateMany"]["args"]["where"]
>;

/** Columns alone, so a write can't reach another table through a relation. */
export type TeamsNewRow<Model extends TeamsModel> = Exclude<
  Data<Operation<Model>["createMany"]["args"]>,
  readonly unknown[]
>;

type Written<Model extends TeamsModel> = Data<Operation<Model>["updateMany"]["args"]>;

export type TeamsChange<Model extends TeamsModel> = {
  [Column in Extract<TeamsColumn<Model>, keyof Written<Model>>]?: Written<Model>[Column];
};
