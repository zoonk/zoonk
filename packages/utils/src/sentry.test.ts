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

function thrownHere() {
  return new Error("timeout");
}

function thrownThere() {
  return new TypeError("fetch failed");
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

  it("keeps one operation and key one issue, whatever was thrown and from wherever", () => {
    const sent = recordReports([
      { error: thrownHere(), key: "lessonStart", operation: "Failed to respond" },
      { error: thrownThere(), key: "lessonStart", operation: "Failed to respond" },
      { key: "lessonStart", operation: "Failed to respond" },
    ]);

    expect(sent.map(({ kind }) => kind)).toStrictEqual(["exception", "exception", "message"]);

    expect(new Set(sent.map(({ context }) => context.fingerprint.join("|")))).toStrictEqual(
      new Set(["failure|Failed to respond|lessonStart"]),
    );
  });
});
