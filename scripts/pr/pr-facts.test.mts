import { expect, test } from "vitest";
import { type IssueComment, codexRequestedAt, codexReviewOf, latestChecks } from "./pr-facts.mts";

const READY = "2026-12-05T13:30:00Z";

function summary(
  status: { code: string; security: string },
  updatedAt = "2026-12-05T13:32:38Z",
): IssueComment {
  return {
    body: `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 {"code_review":{"commit_sha":"older","has_any_findings":false,"has_unresolved_findings":false,"status":"${status.code}"},"security_review":{"commit_sha":"older","has_any_findings":null,"has_unresolved_findings":null,"status":"${status.security}"}} -->\nReviews are triggered when you comment "@codex review".`,
    createdAt: "2026-12-05T13:30:14Z",
    login: "chatgpt-codex-connector[bot]",
    updatedAt,
  };
}

function comment(body: string, createdAt: string, login = "ceolinwill"): IssueComment {
  return { body, createdAt, login, updatedAt: createdAt };
}

test("a review Codex finished on an earlier commit still counts once the PR gets new pushes", () => {
  const done = summary({ code: "completed", security: "completed" });

  const requestedAt = codexRequestedAt({
    comments: [done],
    openedAt: "2026-12-05T13:23:11Z",
    readyTimes: [READY],
  });

  expect(requestedAt).toBe(Date.parse(READY));
  expect(codexReviewOf([done], requestedAt)).toStrictEqual({ started: true, working: false });
});

test("Codex is working while either of its reviews still runs, whichever commit it reviews", () => {
  const requestedAt = Date.parse(READY);

  expect(
    codexReviewOf([summary({ code: "completed", security: "running" })], requestedAt),
  ).toStrictEqual({ started: true, working: true });

  expect(
    codexReviewOf([summary({ code: "queued", security: "completed" })], requestedAt),
  ).toStrictEqual({ started: true, working: true });
});

test("asking for another review waits for Codex to pick it up, and Codex quoting the command doesn't count as asking", () => {
  const done = summary({ code: "completed", security: "completed" });
  const asked = comment("@codex review", "2026-12-05T14:00:00Z");
  const comments = [done, asked];
  const requestedAt = codexRequestedAt({ comments, openedAt: READY, readyTimes: [] });

  expect(requestedAt).toBe(Date.parse(asked.createdAt));
  expect(codexReviewOf(comments, requestedAt)).toStrictEqual({ started: false, working: false });

  const pickedUp = summary({ code: "running", security: "running" }, "2026-12-05T14:00:09Z");

  expect(codexReviewOf([pickedUp, asked], requestedAt)).toStrictEqual({
    started: true,
    working: true,
  });
});

test("a push after the review waits for Codex to pick it up, since its settings may review pushes", () => {
  const done = summary({ code: "completed", security: "completed" });
  const pushedAt = "2026-12-05T13:33:55Z";

  const requestedAt = codexRequestedAt({
    comments: [done],
    openedAt: "2026-12-05T13:23:11Z",
    pushedAt,
    readyTimes: [READY],
  });

  expect(requestedAt).toBe(Date.parse(pushedAt));
  expect(codexReviewOf([done], requestedAt)).toStrictEqual({ started: false, working: false });

  const pickedUp = summary({ code: "running", security: "queued" }, "2026-12-05T13:34:20Z");

  expect(codexReviewOf([pickedUp], requestedAt)).toStrictEqual({ started: true, working: true });
});

test("a comment that only mentions Codex doesn't ask for a review", () => {
  const comments = [comment("thanks @codex, reviewed it myself", "2026-12-05T14:00:00Z")];

  expect(codexRequestedAt({ comments, openedAt: READY, readyTimes: [] })).toBe(Date.parse(READY));
});

test("only Codex's summary comment shows it picked up a request, not another comment or account", () => {
  const requestedAt = Date.parse(READY);
  const later = "2026-12-05T13:31:00Z";

  expect(
    codexReviewOf(
      [
        comment("Here are some suggestions.", later, "chatgpt-codex-connector[bot]"),
        {
          ...summary({ code: "running", security: "running" }, later),
          login: "chatgpt-codex-impostor",
        },
      ],
      requestedAt,
    ),
  ).toStrictEqual({ started: false, working: false });
});

test("comments without a readable marker mean Codex hasn't started", () => {
  const requestedAt = Date.parse(READY);

  expect(codexReviewOf([], requestedAt)).toStrictEqual({ started: false, working: false });

  expect(
    codexReviewOf(
      [
        comment(
          "codex-review-state:v1 {broken} -->",
          "2026-12-05T13:20:00Z",
          "chatgpt-codex-connector[bot]",
        ),
      ],
      requestedAt,
    ),
  ).toStrictEqual({ started: false, working: false });
});

test("a check that ran again on the same commit counts only by its latest run", () => {
  const run = (conclusion: string, startedAt: string, status = "COMPLETED") => ({
    conclusion,
    name: "pr-title",
    startedAt,
    status,
    workflowName: "PR Title",
  });

  const vitest = {
    ...run("SUCCESS", "2026-12-07T11:00:00Z"),
    name: "vitest",
    workflowName: "Vitest",
  };
  const status = { context: "cubic · AI code reviewer", state: "SUCCESS" };

  expect(
    latestChecks([
      run("SUCCESS", "2026-12-07T11:50:40Z"),
      status,
      run("FAILURE", "2026-12-07T11:50:32Z"),
      vitest,
    ]),
  ).toStrictEqual([status, run("SUCCESS", "2026-12-07T11:50:40Z"), vitest]);

  expect(
    latestChecks([run("CANCELLED", "2026-12-07T11:50:32Z"), run("", "", "IN_PROGRESS")]),
  ).toStrictEqual([run("", "", "IN_PROGRESS")]);
});
