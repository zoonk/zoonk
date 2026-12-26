import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { listMisfits } from "@/_test-utils/schools-contract";
import { papersRequestSchema } from "@/lib/schools/file-requests";
import { findPhoneOperation } from "@zoonk/core/schools/phone/run-phone-operation";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const FOLDER = path.resolve(import.meta.dirname, "../../../../../apple/ZoonkSchoolUITests");

const recordedSchema = z.object({
  answers: z.array(
    z.object({
      body: z.object({ data: z.unknown().optional() }).optional(),
      operation: z.string(),
      sent: z.unknown().optional(),
      status: z.number().optional(),
    }),
  ),
});

const files = readdirSync(FOLDER).filter((name) => name.endsWith(".json"));

/** An adult signs in to Zoonk itself, whose contract has tests of its own. */
const OF_THE_LEARNERS = new Set(["createEmailCodeSession", "createEmailSignInCode"]);

/** What a file's request takes, for those with a route of their own. */
const FILE_INPUTS = new Map<string, z.ZodType>([["printPapers", papersRequestSchema]]);

/** What the door wouldn't take. A file may say only a part of what's sent, so what isn't there is no fault. */
function listRefused(operation: string, sent: unknown): string[] {
  const input = FILE_INPUTS.get(operation) ?? findPhoneOperation(operation)?.input;

  if (!input) {
    return ["The door has no such operation"];
  }

  const { error } = input.safeParse(sent ?? {}, { reportInput: true });

  return (error?.issues ?? []).flatMap(({ input: said, message }) =>
    said === undefined ? [] : [message],
  );
}

/**
 * The iPhone's UI tests answer from these files and give an answer only to what they say was sent. So a request the app
 * writes in another way fails there, and one the door wouldn't take fails here.
 */
describe("the answers Zoonk School's tests on iPhone start from", () => {
  it.each(files)("%s is what the door takes and gives", (file) => {
    const { answers } = recordedSchema.parse(
      JSON.parse(readFileSync(path.join(FOLDER, file), "utf8")),
    );

    const wrong = answers
      .filter(({ operation }) => !OF_THE_LEARNERS.has(operation))
      .map(({ body, operation, sent, status }) => ({
        misfits: status === undefined && body ? listMisfits(operation, body.data) : [],
        operation,
        refused: listRefused(operation, sent),
      }))
      .filter(({ misfits, refused }) => misfits.length + refused.length > 0);

    expect(wrong).toStrictEqual([]);
  });
});
