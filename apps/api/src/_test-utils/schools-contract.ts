import { readFileSync } from "node:fs";
import { z } from "zod";
import { SCHOOLS_CONTRACT_PATH } from "../../contract/project.mts";

const dataSchema = z.object({ data: z.record(z.string(), z.unknown()) });
const mediaSchema = z.object({ schema: z.object({ properties: dataSchema }) });
const answerSchema = z.object({ content: z.object({ "application/json": mediaSchema }) });

const operationSchema = z.object({ responses: z.record(z.string(), z.unknown()) });
const pathSchema = z.object({ post: operationSchema.optional() });
const componentsSchema = z.object({ schemas: z.record(z.string(), z.unknown()) });

/** A definition is where the checker looks for what the contract calls a component. */
const written = readFileSync(SCHOOLS_CONTRACT_PATH, "utf8").replaceAll(
  "#/components/schemas/",
  "#/definitions/",
);

const contract = z
  .object({ components: componentsSchema, paths: z.record(z.string(), pathSchema) })
  .parse(JSON.parse(written));

const checks = new Map<string, z.ZodType>();

function readCheck(operation: string): z.ZodType {
  const known = checks.get(operation);

  if (known) {
    return known;
  }

  const answer = contract.paths[`/schools/${operation}`]?.post?.responses["200"];
  const { data } = answerSchema.parse(answer).content["application/json"].schema.properties;

  const check = z.fromJSONSchema(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Our own generator wrote the file.
    { ...data, definitions: contract.components.schemas },
    { defaultTarget: "openapi-3.0" },
  );

  checks.set(operation, check);
  return check;
}

/** What of an operation's answer an app made from the contract couldn't read. Empty when all of it fits. */
export function listMisfits(operation: string, data: unknown): string[] {
  const { error } = readCheck(operation).safeParse(data);
  return error?.issues.map(({ message, path }) => `${path.join(".")}: ${message}`) ?? [];
}
