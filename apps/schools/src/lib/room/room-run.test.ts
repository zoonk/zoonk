import { describe, expect, it } from "vitest";
import {
  type RoomMove,
  type RoomRun,
  type RoomSet,
  countBars,
  getCurrent,
  getTeamPlaces,
  hasNext,
  listToSave,
  moveRun,
  splitTeams,
  startRun,
} from "./room-run";

const set: RoomSet = {
  questions: ["a", "b", "c", "d", "e", "f"].map((id, index) => ({
    context: null,
    id,
    image: null,
    isTrueFalse: false,
    language: "en",
    level: Math.floor(index / 2) - 1,
    options: ["one", "two", "three"],
    question: "Which?",
    reason: null,
    right: 1,
    visual: null,
  })),
  sealed: "sealed",
  skillId: "skill",
  title: "Ratios",
};

const start = (over: Partial<Parameters<typeof startRun>[0]> = {}) =>
  startRun({ isRace: false, now: 0, set, teams: [], way: "cards", ...over });

const play = (run: RoomRun, ...moves: RoomMove[]) =>
  moves.reduce((before, move) => moveRun({ move, now: 1, run: before, set }), run);

const answer = (enrollmentId: string, choice: number, via: "card" | "tap" = "card") =>
  ({ at: "2026-09-15T15:00:00.000Z", choice, enrollmentId, kind: "answer", via }) as const;

describe("a room's questions on the teacher's phone", () => {
  it("lets a student change their mind until the answer is shown, and never after", () => {
    const run = play(
      start(),
      answer("ana", 0),
      answer("ana", 1),
      { kind: "show" },
      answer("ana", 2),
    );

    expect(getCurrent(run)?.answers.ana?.choice).toBe(1);
  });

  it("keeps what the teacher tapped for a student, whatever a card says before or after", () => {
    const tapped = play(start(), answer("bo", 2, "tap"), answer("bo", 0));

    expect(getCurrent(tapped)?.answers.bo).toMatchObject({ choice: 2, via: "tap" });

    const confirmed = play(start(), answer("bo", 2), answer("bo", 2, "tap"), answer("bo", 0));

    expect(getCurrent(confirmed)?.answers.bo).toMatchObject({ choice: 2, via: "tap" });
  });

  it("sends each question once it's over, and never one that can still change", () => {
    const run = play(start(), answer("ana", 1));

    expect(listToSave(run)).toStrictEqual([]);

    const shown = play(run, { kind: "show" });

    expect(listToSave(shown)).toMatchObject([{ answers: [{ choice: 1 }], questionId: "a" }]);

    const next = play(shown, { kind: "saved", questionIds: ["a"] }, { kind: "next" });

    expect(listToSave(next)).toStrictEqual([]);
  });

  it("ends after five", () => {
    const turn: RoomMove[] = [{ kind: "show" }, { kind: "next" }];
    const run = play(start(), ...turn, ...turn, ...turn, ...turn);

    expect(run.asked).toHaveLength(5);
    expect(hasNext(run, set)).toBe(false);
    expect(play(run, ...turn).isOver).toBe(true);
  });

  it("counts hands for the class, with nobody's name", () => {
    const run = play(
      start({ way: "hands" }),
      { count: 12, kind: "hands", place: 1 },
      { count: 3, kind: "hands", place: 2 },
      { kind: "show" },
    );

    const [asked] = run.asked;
    const [question] = set.questions;

    expect(asked && question && countBars({ asked, question })).toStrictEqual([0, 12, 3]);
    expect(listToSave(run)).toMatchObject([{ answers: [], hands: [0, 12, 3] }]);
  });

  it("moves each table by the part of it that got it, and leaves out who didn't answer", () => {
    const run = play(
      start({
        isRace: true,
        teams: [
          ["ana", "bo"],
          ["cy", "dee", "eli"],
        ],
      }),
      answer("ana", 1),
      answer("cy", 1),
      answer("dee", 0),
      { kind: "show" },
    );

    expect(getTeamPlaces({ run, set })).toStrictEqual([1 / 6, 0.5 / 6]);
  });

  it("splits a class into even tables", () => {
    const enrollmentIds = Array.from({ length: 26 }, (_, index) => String(index));
    const teams = splitTeams({ count: 4, enrollmentIds });

    expect(teams.map((team) => team.length)).toStrictEqual([7, 6, 7, 6]);
    expect(teams.flat()).toStrictEqual(enrollmentIds);
  });
});
