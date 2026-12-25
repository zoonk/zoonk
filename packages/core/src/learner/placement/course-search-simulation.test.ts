import { describe, expect, it } from "vitest";
import {
  type CourseSearchAnswer,
  type CourseSearchTopic,
  courseOpeningPosition,
  courseProbePositions,
  courseSearch,
} from "./course-search";

function chain(count: number, bank: number, areas = 1): CourseSearchTopic[] {
  const positions = new Set(courseProbePositions(count, bank));

  return Array.from({ length: count }, (_, index) => ({
    askable: true,
    id: String(index),
    itemIds: positions.has(index) ? [String(2 * index), String(2 * index + 1)] : [],
    lessons: 1,
    sectionTitle: String(Math.floor((index * areas) / count)),
  }));
}

type Profile = "calibrated" | "novice" | "overclaim";

function openingPosition(position: number | null) {
  return position ?? courseOpeningPosition(null);
}

const SEEDS = [42, 8506, 29_009, 71_455, 98_179];
const GUESS_RATES = [1 / 24, 1 / 24, 1 / 32];

function sample(
  count: number,
  bank: number,
  profile: Profile,
  position: number | null,
  initialSeed: number,
) {
  let seed = initialSeed;
  const all = courseProbePositions(count);
  const sorted = all.toSorted((a, b) => a - b);
  const target = openingPosition(position) * (count - 1);
  const opening = sorted.reduce((a, b) => (Math.abs(a - target) <= Math.abs(b - target) ? a : b));
  const index = sorted.indexOf(opening);

  const ready = new Set(
    [...new Set([...sorted.slice(Math.max(0, index - 1), index + 2), ...all])].slice(0, bank),
  );

  const topics = chain(count, 16).map((topic, i) =>
    ready.has(i) ? topic : { ...topic, itemIds: [] },
  );

  function draw() {
    seed = (seed * 1_664_525 + 1_013_904_223) % 2 ** 32;
    return seed / 2 ** 32;
  }

  let high = 0;
  let known = 0;
  let found = 0;
  let short = 0;
  let longest = 0;
  const states = new Map<number, ReturnType<typeof courseSearch>>();
  const draws = 10_000;

  for (let trial = 0; trial < draws; trial += 1) {
    const center = profile === "overclaim" ? 0.1 : position;

    const fraction =
      center === null
        ? draw() * 0.85
        : center + 0.2 * Math.sqrt(-2 * Math.log(1 - draw())) * Math.cos(2 * Math.PI * draw());

    const boundary =
      profile === "novice" ? 0 : Math.min(count, Math.max(0, Math.round(count * fraction)));

    const skills = topics.map(
      (_, i) => draw() < (i < boundary ? 0.9 : 0.03) && profile !== "novice",
    );

    const responses = skills.flatMap((learned, i) => {
      const first = draw() < (learned ? 0.85 : GUESS_RATES[i % 3]!);
      const second = draw() < (learned ? 0.85 : GUESS_RATES[(i + 1) % 3]!);
      // The seeds were gated with three draws a topic; two would give other learners.
      draw();
      return [first, second];
    });

    const answers: CourseSearchAnswer[] = [];
    const ceiling = Math.min(8, count * 2);
    let path = 1;

    for (;;) {
      const state =
        states.get(path) ??
        courseSearch({ answers, ceiling, position: openingPosition(position), topics });

      states.set(path, state);

      if (!state.itemId) {
        const start = topics.findIndex((topic) => !state.startedPast.has(topic.id));
        high += Number(start >= boundary + 3);
        short += Number(start === 0 && answers.length <= 3);
        longest = Math.max(longest, answers.length);
        known += skills.slice(0, boundary).filter(Boolean).length;
        found += skills.slice(0, Math.min(start, boundary)).filter(Boolean).length;
        break;
      }

      if (answers.length >= ceiling || answers.some((a) => a.itemId === state.itemId)) {
        throw new Error("The search exceeded the ceiling or repeated an item.");
      }

      const correct = responses[Number(state.itemId)] ?? false;
      path = 2 * path + Number(correct);
      answers.push({ correct, itemId: state.itemId });
    }
  }

  return { found: known ? found / known : 0, high: high / draws, longest, short: short / draws };
}

function estimate(values: number[]) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;

  const margin =
    2 *
    Math.sqrt(
      values.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
        (values.length * (values.length - 1)),
    );

  return { margin, mean };
}

function simulate(count: number, bank: number, profile: Profile, position: number | null) {
  const rows = SEEDS.map((seed) => sample(count, bank, profile, position, seed));
  const stat = (key: keyof (typeof rows)[number]) => estimate(rows.map((row) => row[key]));

  return {
    found: stat("found").mean,
    foundMargin: stat("found").margin,
    high: stat("high").mean,
    highMargin: stat("high").margin,
    longest: Math.max(...rows.map((row) => row.longest)),
    short: stat("short").mean,
    shortMargin: stat("short").margin,
  };
}

describe("course search on a frozen bank", () => {
  it.each([
    { count: 12, recovered: 0 },
    { count: 40, recovered: 0.75 },
  ])("measures calibrated learners on $count topics", ({ count, recovered }) => {
    const measured = simulate(count, 16, "calibrated", null);

    expect(measured.longest).toBeLessThanOrEqual(8);
    expect(measured.high + measured.highMargin).toBeLessThanOrEqual(0.03);
    expect(measured.found - measured.foundMargin).toBeGreaterThanOrEqual(recovered);
  });

  it("ends at lesson one for novices with an 8-topic bank", () => {
    const measured = simulate(40, 8, "novice", 0.75);

    expect(measured.short - measured.shortMargin).toBeGreaterThanOrEqual(0.85);
  });

  it("protects an overclaim learner", () => {
    const measured = simulate(40, 16, "overclaim", 0.75);

    expect(measured.high + measured.highMargin).toBeLessThanOrEqual(0.08);
  });
});

function verifyEveryExit(topics: readonly CourseSearchTopic[], answers: CourseSearchAnswer[] = []) {
  const ceiling = Math.min(topics.length * 2, 8);
  const state = courseSearch({ answers, ceiling, position: 0.5, topics });
  const evidence = new Map(answers.map((answer) => [answer.itemId, answer.correct]));
  const skipped = topics.filter((topic) => state.startedPast.has(topic.id));

  for (const topic of skipped) {
    const area = topics.filter((other) => other.sectionTitle === topic.sectionTitle);

    const firstMiss = area.findIndex((other) =>
      other.itemIds.some((id) => evidence.get(id) === false),
    );

    const end = firstMiss === -1 ? area.length : firstMiss;
    const possibleBoundaries = area.slice(area.indexOf(topic), end);

    expect(topic.askable).toBe(true);
    expect(topic).not.toBe(topics.at(-1));

    expect(possibleBoundaries.some((other) => other.itemIds.some((id) => evidence.get(id)))).toBe(
      true,
    );

    expect(
      topics
        .slice(topics.indexOf(topic))
        .some((other) => new Set(other.itemIds.filter((id) => evidence.get(id))).size >= 2),
    ).toBe(true);
  }

  expect(state.itemId && evidence.has(state.itemId)).toBeFalsy();
  expect(answers.length + Number(Boolean(state.itemId))).toBeLessThanOrEqual(ceiling);

  if (state.itemId) {
    for (const correct of [true, false]) {
      verifyEveryExit(topics, [...answers, { correct, itemId: state.itemId }]);
    }
  }
}

describe("every stopping point", () => {
  it("ends after confirming the penultimate topic on an all-right five-topic course", () => {
    const topics = chain(5, 5);
    const answers: CourseSearchAnswer[] = [];

    while (answers.length < 8) {
      const { itemId } = courseSearch({ answers, ceiling: 8, position: 0.5, topics });

      if (!itemId) {
        break;
      }

      answers.push({ correct: true, itemId });
    }

    expect(answers.map((answer) => answer.itemId)).toStrictEqual(["4", "5", "6", "7"]);
  });

  it.each([1, 3])(
    "keeps every early exit in %i independent areas inside its proven boundary",
    (areas) => {
      const topics = chain(40, 16, areas).map((topic, i) =>
        i === 3 ? { ...topic, askable: false, itemIds: [] } : topic,
      );

      expect.hasAssertions();

      verifyEveryExit(topics);

      if (areas > 1) {
        verifyEveryExit(topics.map((topic, i) => ({ ...topic, sectionTitle: String(i % areas) })));
      }
    },
  );
});

describe("knowledge across syllabus modules", () => {
  it("measures uneven learners on 40 topics in 3 areas", () => {
    const areas = 3;
    const topics = chain(40, 16, areas);
    const groups = [...Map.groupBy(topics, (topic) => topic.sectionTitle).values()];
    const states = new Map<number, ReturnType<typeof courseSearch>>();
    let seed = 0;

    const draw = () => {
      seed = (seed * 1_664_525 + 1_013_904_223) % 2 ** 32;
      return seed / 2 ** 32;
    };

    const highBySeed: number[] = [];

    let found = 0;

    for (let trial = 0; trial < SEEDS.length * 10_000; trial += 1) {
      if (trial % 10_000 === 0) {
        seed = SEEDS[trial / 10_000]!;
      }

      const fraction = Math.max(
        0,
        Math.min(
          1,
          0.5 + 0.2 * Math.sqrt(-2 * Math.log(1 - draw())) * Math.cos(2 * Math.PI * draw()),
        ),
      );

      const strong = Math.floor(draw() * areas),
        weak = (strong + 1) % areas;

      const ends = groups.map((group, area) => {
        const extent = area === strong ? 0.75 + draw() * 0.25 : fraction;

        if (area === weak) {
          return Math.round(group.length * draw() * 0.25);
        }

        return Math.round(group.length * extent);
      });

      const prefix = new Set(
        groups.flatMap((group, area) => group.slice(0, ends[area]).map((topic) => topic.id)),
      );

      const learned = topics.map((topic) => draw() < (prefix.has(topic.id) ? 0.9 : 0.03));

      const responses = learned.flatMap((learnedTopic, i) => [
        draw() < (learnedTopic ? 0.85 : GUESS_RATES[i % 3]!),
        draw() < (learnedTopic ? 0.85 : GUESS_RATES[(i + 1) % 3]!),
      ]);

      const answers: CourseSearchAnswer[] = [];
      let path = 1;

      for (;;) {
        const state =
          states.get(path) ?? courseSearch({ answers, ceiling: 8, position: 0.5, topics });

        states.set(path, state);

        if (!state.itemId) {
          const overshot = Number(
            groups.some(
              (group, i) =>
                group.filter((topic) => state.startedPast.has(topic.id)).length >= ends[i]! + 3,
            ),
          );

          const seedIndex = Math.floor(trial / 10_000);
          highBySeed[seedIndex] = (highBySeed[seedIndex] ?? 0) + overshot;

          const knownTopics = topics.filter(
            (topic) => prefix.has(topic.id) && learned[Number(topic.id)],
          );

          found += knownTopics.filter((topic) => state.startedPast.has(topic.id)).length;
          break;
        }

        if (answers.length >= 8) {
          throw new Error("Question ceiling exceeded");
        }

        const correct = responses[Number(state.itemId)]!;
        answers.push({ correct, itemId: state.itemId });
        path = path * 2 + Number(correct);
      }
    }

    const high = estimate(highBySeed.map((total) => total / 10_000));

    expect(found).toBeGreaterThan(0);
    expect(high.mean + high.margin).toBeLessThanOrEqual(0.08);
  });
});
