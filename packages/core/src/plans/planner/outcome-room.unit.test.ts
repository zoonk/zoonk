import { describe, expect, it } from "vitest";
import { makeRoomForOutcomes } from "./outcome-room";
import { type QueueUnit } from "./plan-units";

function unit(attrs: Partial<QueueUnit> & Pick<QueueUnit, "key">): QueueUnit {
  return {
    area: "Natureza",
    chapterId: null,
    kind: "lesson",
    lessonId: null,
    minutes: 3,
    phase: 0,
    skillId: attrs.key,
    title: attrs.key,
    ...attrs,
  };
}

describe(makeRoomForOutcomes, () => {
  it("leaves out a skill's later parts without its earlier ones, which share its key", () => {
    const core = unit({ key: "skill:optics" });
    const depth = unit({ depth: true, key: "skill:optics" });
    const essay = unit({ area: "Redação", key: "skill:essay", outcome: true });
    const thesis = unit({ area: "Redação", key: "skill:thesis", outcome: true });

    const room = makeRoomForOutcomes({
      dropsOutcome: (list) => list.length > 3,
      units: [core, essay, depth, thesis],
    });

    expect(room.kept).toStrictEqual([core, essay, thesis]);
    expect(room.leftOut).toStrictEqual([depth]);
  });

  it("keeps the bases an outcome builds on, and gives way from the last outcome when they don't fit", () => {
    const intro = unit({ key: "skill:intro" });
    const sql = unit({ key: "skill:sql" });
    const python = unit({ key: "skill:python" });
    const sqlProject = unit({ key: "skill:sql-project", outcome: true });
    const fullProject = unit({ key: "skill:full-project", outcome: true });

    const room = makeRoomForOutcomes({
      dropsOutcome: (list) => list.length > 3,
      prerequisites: new Map([
        ["skill:sql-project", ["skill:sql"]],
        ["skill:full-project", ["skill:python", "skill:sql-project"]],
      ]),
      units: [intro, sql, sqlProject, python, fullProject],
    });

    expect(room.kept).toStrictEqual([intro, sql, sqlProject]);
    expect(room.leftOut).toStrictEqual([python, fullProject]);
  });

  it("leaves out what builds on an outcome that gave way, so nothing is taught without it", () => {
    const small = unit({ key: "skill:small-project", outcome: true });
    const big = unit({ key: "skill:big-project", minutes: 12, outcome: true });
    const followUp = unit({ key: "skill:follow-up" });

    const room = makeRoomForOutcomes({
      dropsOutcome: (list) => list.reduce((total, item) => total + item.minutes, 0) > 9,
      prerequisites: new Map([["skill:follow-up", ["skill:big-project"]]]),
      units: [small, big, followUp],
    });

    expect(room.kept).toStrictEqual([small]);
    expect(room.leftOut).toStrictEqual([big, followUp]);
  });
});
