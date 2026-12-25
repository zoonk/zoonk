import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { mockProgressDay } from "../_test-utils/progress-day";
import { studiedDayFixture } from "./_test-utils/studied-day";
import { getCurrentUserProgress } from "./get-current-user-progress";
import { getEnergyData } from "./get-energy-data";
import { getLearningActivity } from "./get-learning-activity";
import { getScoreHistory } from "./get-score-history";
import { getCurrentUserScorePatterns } from "./get-score-patterns";
import { getStudiedToday } from "./get-studied-today";

const TODAY = new Date("2026-10-14T00:00:00.000Z");

describe("stats render reads", () => {
  it.each([
    ["buddy studied", getStudiedToday],
    ["overview", getCurrentUserProgress],
    ["energy", getEnergyData],
    ["activity", getLearningActivity],
    ["patterns", getCurrentUserScorePatterns],
    ["score", () => getScoreHistory({ locale: "en" })],
  ] as const)("reads %s without writing", async (_name, read) => {
    const user = await userFixture();

    await studiedDayFixture({ date: TODAY, userId: user.id });

    mockSession(user.id);

    mockProgressDay(TODAY);

    const counts = await countDatabaseStatements(async () => read());

    expect(counts.writes).toBe(0);
    expect(counts.result).not.toBeNull();
  });
});
