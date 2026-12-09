import { describe, expect, it } from "vitest";
import { keepLoggedErrorsAnonymous } from "./sentry";

const LEARNER = "01a246c7-9094-78b6-9054-720ee49487ec";

describe(keepLoggedErrorsAnonymous, () => {
  it("keeps a logged error's line without the values logged beside it or the ids in it", () => {
    const event = keepLoggedErrorsAnonymous({
      exception: { values: [{ value: `No memory row for ${LEARNER}` }] },
      extra: {
        arguments: [`Could not read memory for learner ${LEARNER}.`, LEARNER, { goal: "x" }],
      },
      logger: "console",
    });

    expect(event).toStrictEqual({
      exception: { values: [{ value: "No memory row for :id" }] },
      extra: { log: "Could not read memory for learner :id." },
      logger: "console",
      message: undefined,
    });
  });

  it("titles a log without an Error by its line, never the values joined after it", () => {
    const joined = "Email send failed learner@example.com bounced";

    const event = keepLoggedErrorsAnonymous({
      exception: { values: [{ value: joined }] },
      extra: { arguments: ["Email send failed", "learner@example.com bounced"] },
      logger: "console",
      message: joined,
    });

    expect(event).toStrictEqual({
      exception: { values: [{ value: "Email send failed" }] },
      extra: { log: "Email send failed" },
      logger: "console",
      message: "Email send failed",
    });
  });

  it("leaves an error reported on purpose as it was sent", () => {
    const event = {
      exception: { values: [{ value: `Run ${LEARNER} failed` }] },
      extra: { keep: 1 },
    };

    expect(keepLoggedErrorsAnonymous(event)).toBe(event);
  });
});
