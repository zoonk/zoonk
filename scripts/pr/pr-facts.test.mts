import { expect, test } from "vitest";
import { codexReviewOf } from "./pr-facts.mts";

function marker(codeStatus: string, securityStatus: string, sha = "head"): string {
  return `<!-- codex-review-state:v1 {"code_review":{"commit_sha":"${sha}","has_any_findings":null,"status":"${codeStatus}"},"security_review":{"commit_sha":"${sha}","has_any_findings":null,"status":"${securityStatus}"}} -->`;
}

test("Codex is working while either of its reviews of the head still runs", () => {
  expect(codexReviewOf(marker("running", "running"), "head")).toStrictEqual({
    started: true,
    working: true,
  });

  expect(codexReviewOf(marker("completed", "running"), "head")).toStrictEqual({
    started: true,
    working: true,
  });
});

test("Codex is done once both reviews of the head completed", () => {
  expect(codexReviewOf(marker("completed", "completed"), "head")).toStrictEqual({
    started: true,
    working: false,
  });
});

test("a review of an older commit says nothing about the head", () => {
  expect(codexReviewOf(marker("running", "running", "old"), "head")).toStrictEqual({
    started: false,
    working: false,
  });
});

test("comments without a readable marker mean Codex hasn't started", () => {
  expect(codexReviewOf("", "head")).toStrictEqual({ started: false, working: false });

  expect(codexReviewOf("codex-review-state:v1 {broken} -->", "head")).toStrictEqual({
    started: false,
    working: false,
  });
});
