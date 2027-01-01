import { type SupportedLocale } from "@zoonk/utils/locale";
import { toSearchWords } from "@zoonk/utils/search-words";
import { describe, expect, it } from "vitest";
import { findCourses, indexCourses, listCourseTopics } from "./find-courses";

const TOPICS = [
  { id: "business", name: "Business" },
  { id: "exams", name: "Exams" },
  { id: "languages", name: "Languages" },
];

function course({
  lessons = [],
  line = "",
  title,
  topicId = null,
}: {
  lessons?: string[];
  line?: string;
  title: string;
  topicId?: string | null;
}) {
  return { about: [line, "Lumen", ...lessons], id: title, title, topicId };
}

const COURSES = [
  course({
    line: "Rereading makes notes feel familiar to you.",
    title: "Why you blank on what you studied",
    topicId: "exams",
  }),
  course({
    lessons: ["Hear the fare", "Ask for a receipt"],
    line: "Words you know on paper can sound new to you.",
    title: "Catch what the taxi driver just said",
    topicId: "languages",
  }),
  course({
    line: "Your competitor’s price covers their rent, not yours.",
    title: "Set your price without copying a competitor",
    topicId: "business",
  }),
  course({ line: "Leave out what you know.", title: "Turn your goal into a plan" }),
  course({
    line: "Learn it inside a sentence.",
    title: "Words you’ll never say",
    topicId: "languages",
  }),
  course({ line: "Read for one decision.", title: "Put that book to work", topicId: "business" }),
  course({
    line: "Turn on the clock.",
    title: "A practice exam under real time",
    topicId: "exams",
  }),
  course({ line: "Say it out loud.", title: "Practice a real conversation", topicId: "languages" }),
  course({ line: "Keep it to one page.", title: "Fit your slides on one page", topicId: "exams" }),
];

const index = indexCourses({ courses: COURSES, topics: TOPICS });

const say = (line: string, code = "") => ({
  code: toSearchWords(code),
  lines: [line],
  words: toSearchWords(line),
});

const find = (words: string) =>
  findCourses({ index, language: "en", words }).map(({ course: { title } }) => title);

describe(findCourses, () => {
  it("answers a whole sentence with the course about it, not with every course that says “your”", () => {
    expect(find("set a price for your cakes")).toStrictEqual([
      "Set your price without copying a competitor",
    ]);
  });

  it("finds a course by a lesson, its topic, its product and half a word", () => {
    expect(find("receipt")).toStrictEqual(["Catch what the taxi driver just said"]);
    expect(find("business")).toHaveLength(2);
    expect(find("lumen")).toHaveLength(COURSES.length);
    expect(find("rece or taxi")).toStrictEqual(["Catch what the taxi driver just said"]);
    expect(find("compet")).toStrictEqual(["Set your price without copying a competitor"]);
  });

  it("finds a course by what its screens say, and never by a word that only starts alike", () => {
    const own = indexCourses({
      courses: [
        { ...course({ title: "Ligue para alugar" }), said: say("Você só precisa falar.") },
        { ...course({ title: "Corrija um erro" }), said: say("Ele volta em três dias.") },
      ],
      topics: [],
    });

    const titles = (words: string) =>
      findCourses({ index: own, language: "pt", words }).map(({ course: { title } }) => title);

    expect(titles("falar")).toStrictEqual(["Ligue para alugar"]);
    expect(titles("preço")).toStrictEqual([]);
  });

  it("shows what a lesson says about it, before the ones that only have it in their code", () => {
    const own = indexCourses({
      courses: [
        { ...course({ title: "Send one" }), said: say("This sends it.", "{ timeout: 30 }") },
        { ...course({ title: "Wait less" }), said: say("A timeout of 30 seconds stops it.") },
        { ...course({ title: "Pick a timeout" }), said: say("Half a minute is plenty.") },
      ],
      topics: [],
    });

    const lines = (words: string) =>
      findCourses({ index: own, language: "en", words }).map(({ course: { title }, line }) => [
        title,
        line,
      ]);

    expect(lines("timeout")).toStrictEqual([
      ["Pick a timeout", null],
      ["Wait less", "A timeout of 30 seconds stops it."],
    ]);

    expect(lines("sends")).toStrictEqual([["Send one", null]]);
  });

  it("finds first what says it word for word", () => {
    const own = indexCourses({
      courses: [
        course({ line: "An agent that reads your code", title: "Code review" }),
        course({ line: "A shop online. No code needed", title: "Build a site" }),
      ],
      topics: [],
    });

    expect(findCourses({ index: own, language: "en", words: "no code" })[0]).toMatchObject({
      course: { title: "Build a site" },
    });
  });

  it("finds a lesson that says it word for word beside a course that needs it", () => {
    const own = indexCourses({
      courses: [
        { ...course({ line: "You need an API key", title: "Ask a model" }), said: say("") },
        {
          ...course({ title: "Email your buyers" }),
          said: {
            code: [],
            lines: ["Make a key next.", "Copy the API key it shows."],
            words: toSearchWords("Make a key next. Copy the API key it shows."),
          },
        },
        { ...course({ title: "Press a key" }), said: say("Any key goes on.") },
      ],
      topics: [],
    });

    const found = findCourses({ index: own, language: "en", words: "api key" });

    expect(found.map(({ course: { title }, line }) => [title, line])).toStrictEqual([
      ["Ask a model", null],
      ["Email your buyers", "Copy the API key it shows."],
    ]);
  });

  it("finds nothing for what no course is about", () => {
    expect(find("fix my bicycle")).toStrictEqual([]);
  });

  it("reads words in a script without spaces and past accents", () => {
    const own = indexCourses({
      courses: [
        course({ title: "値段の決め方" }),
        course({ title: "タクシーで話す" }),
        course({ line: "Você não precisa brigar.", title: "Cobre sem vergonha" }),
      ],
      topics: [],
    });

    const titles = (words: string, language: SupportedLocale) =>
      findCourses({ index: own, language, words }).map(({ course: { title } }) => title);

    expect(titles("値段", "ja")).toStrictEqual(["値段の決め方"]);
    expect(titles("nao preciso", "pt")).toStrictEqual(["Cobre sem vergonha"]);
  });

  it.each<[SupportedLocale, string, string, string]>([
    ["en", "why does my lamp flicker", "Stop a lamp that flickers", "Hang a lamp from a hook"],
    ["it", "pulire il paralume", "Pulisci i paralumi di stoffa", "Appendi il lampadario"],
    ["pt", "cartões para comprar", "Compre sem usar o cartão", "Guarde para viajar"],
    ["ko", "복도가 어두워요", "밤에 복도를 밝히기", "전구를 갈기"],
    ["pl", "wymiana żarówek", "Wymieniaj żarówki raz na lata", "Powieś żyrandol"],
  ])("in %s, finds “%s” under other endings", (language, words, title, other) => {
    const own = indexCourses({
      courses: [other, title].map((name) => course({ title: name })),
      topics: [],
    });

    expect(findCourses({ index: own, language, words })[0]).toMatchObject({ course: { title } });
  });

  it.each<[SupportedLocale, string, string]>([
    ["en", "AI", "Write with AI"],
    ["en", "Go", "Build servers in Go"],
    ["en", "car", "Repair a car"],
    ["fr", "car", "Louer un car"],
    ["fr", "C++", "Les pointeurs en C++"],
    ["en", "learn C#", "Classes in C#"],
  ])("in %s, finds a course about “%s”", (language, words, title) => {
    const own = indexCourses({
      courses: ["How to sing", "Drawing in C", title].map((name) => course({ title: name })),
      topics: [],
    });

    expect(
      findCourses({ index: own, language, words }).map((found) => found.course.title),
    ).toStrictEqual([title]);
  });

  it("finds a word inside a sentence's small words only where it's whole", () => {
    const own = indexCourses({
      courses: [course({ title: "Rest after a run" }), course({ title: "Aftercare for tattoos" })],
      topics: [],
    });

    expect(
      findCourses({ index: own, language: "en", words: "aftercare" }).map(
        ({ course: { title } }) => title,
      ),
    ).toStrictEqual(["Aftercare for tattoos"]);
  });

  it("still finds what most of a page is about", () => {
    const own = indexCourses({
      courses: ["Lift at the gym", "Rest at the gym", "Eat before the gym", "Join a gym"].map(
        (title) => course({ title }),
      ),
      topics: [],
    });

    expect(findCourses({ index: own, language: "en", words: "my gym" })).toHaveLength(4);

    expect(
      findCourses({ index: own, language: "en", words: "learn to play the guitar" }),
    ).toStrictEqual([]);
  });
});

describe(listCourseTopics, () => {
  it("leaves out a topic with no course", () => {
    expect(
      listCourseTopics({
        courses: COURSES,
        topics: [...TOPICS, { id: "empty", name: "Empty" }],
      }).map(({ slug }) => slug),
    ).toStrictEqual(["business", "exams", "languages"]);
  });

  it.each([[["Exams", "Exams!", "Exams"]], [["Exams 2", "Exams 3", "Exams"]]])(
    "gives topics that read alike addresses of their own: %j",
    (names) => {
      const slugs = listCourseTopics({
        courses: COURSES,
        topics: TOPICS.map(({ id }, place) => ({ id, name: names[place] ?? "" })),
      }).map(({ slug }) => slug);

      expect(new Set(slugs).size).toBe(slugs.length);
    },
  );
});
