import { readFile } from "node:fs/promises";
import { createDeterministicStringFieldScorer } from "@/lib/deterministic-string-field-scorer";
import { type Task } from "@/lib/types";
import {
  type UploadVisibility,
  classifyUploadVisibility,
} from "@zoonk/ai/tasks/research/upload-visibility";
import { TEST_CASES, type UploadVisibilityInput } from "./test-cases";

export type UploadVisibilityExpected = { visibility: "public" | "private" };

const FIXTURES = new URL("../../../data/upload-visibility/", import.meta.url);

async function classifyUpload({ pdf, ...input }: UploadVisibilityInput) {
  if (!pdf) {
    return classifyUploadVisibility(input);
  }

  const data = new Uint8Array(await readFile(new URL(pdf, FIXTURES)));

  return classifyUploadVisibility({
    ...input,
    document: { ...input.document, file: { data, mediaType: "application/pdf" } },
  });
}

export const uploadVisibilityTask: Task<
  UploadVisibilityInput,
  UploadVisibility,
  UploadVisibilityExpected
> = {
  description:
    "Decide whether an upload is a document its publisher made public or must stay private",
  generate: classifyUpload,
  id: "upload-visibility",
  name: "Upload visibility",
  priorities: {
    distribution: "private",
    first: "cost",
    reads: "Code decides whether an upload is shared and labels it",
    reason: "Code checks the answer; every model was right, so the cheapest",
    waits: "Nobody: background work",
  },
  score: createDeterministicStringFieldScorer<UploadVisibilityExpected>({
    expectedLabel: "Expected visibility",
    field: "visibility",
    generatedLabel: "Generated visibility",
    getAcceptedValues: (expected) => (expected ? [expected.visibility] : []),
    otherOutputFields: ["documentKind", "language", "publisher", "title"],
  }),
  testCases: TEST_CASES,
};
