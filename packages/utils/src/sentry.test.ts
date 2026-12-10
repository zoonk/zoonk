import { describe, expect, it } from "vitest";
import { sendFailureReport } from "./sentry";

type Sent = { context: { fingerprint: string[] }; kind: string; title: string };

function recordReports(reports: Parameters<typeof sendFailureReport>[1][]): Sent[] {
  const sent: Sent[] = [];

  const sentry = {
    captureException: (error: unknown, context: Sent["context"]) =>
      sent.push({ context, kind: "exception", title: String(error) }),
    captureMessage: (title: string, context: Sent["context"]) =>
      sent.push({ context, kind: "message", title }),
  };

  reports.forEach((report) => sendFailureReport(sentry, report));
  return sent;
}

describe(sendFailureReport, () => {
  it("opens one issue per operation and key, so a newly failing action gets its own", () => {
    const sent = recordReports([
      { key: "renameGoal", operation: "Refused what its screen sent" },
      { key: "renameGoal", operation: "Refused what its screen sent" },
      { key: "saveAnswer", operation: "Refused what its screen sent" },
    ]);

    const fingerprints = sent.map(({ context }) => context.fingerprint.join("|"));

    expect(fingerprints[0]).toBe(fingerprints[1]);
    expect(fingerprints[2]).not.toBe(fingerprints[0]);

    expect(sent.map(({ title }) => title)).toStrictEqual([
      "Refused what its screen sent: renameGoal",
      "Refused what its screen sent: renameGoal",
      "Refused what its screen sent: saveAnswer",
    ]);
  });

  it("sends a thrown Error with its stack, still grouped by operation and key", () => {
    const [sent] = recordReports([
      { error: new Error("timeout"), key: "lessonStart", operation: "Failed to respond" },
    ]);

    expect(sent).toStrictEqual({
      context: expect.objectContaining({
        fingerprint: ["{{ default }}", "Failed to respond", "lessonStart"],
      }),
      kind: "exception",
      title: "Error: timeout",
    });
  });
});
