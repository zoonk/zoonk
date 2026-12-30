import { getExampleTargetLanguage } from "@/components/demo/demo-certificate-story";
import { type PublicPerson, type PublicSkill } from "@zoonk/core/people/public/contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

const picture = (name: string) => `/marketing/people/${name}.svg`;

/** An invented company, like everyone in these pictures. */
export const SHOP = { color: "#0f766e", logo: null, name: "Tamberly", slug: "tamberly" };

const YEAR = { college: 2019, collegeEnd: 2021, job: 2026 };

function useProjects(): PublicPerson["projects"] {
  const t = useExtracted("personDemo");

  return [
    {
      id: "shelves",
      imageUrl: picture("shelf-map"),
      line: t({
        description: "Under “Which shelves go empty first”, somebody's own work on their page.",
        message: "One shop, drawn from what it sold",
      }),
      title: t({
        description: "Something an invented data analyst at a grocery store made, on their page.",
        message: "Which shelves go empty first",
      }),
    },
    {
      id: "weeks",
      imageUrl: picture("warm-weeks"),
      line: t({
        description: "Under “Ice cream and warm weeks”, somebody's own work on their page.",
        message: "A year of sales beside the weather",
      }),
      title: t({
        description:
          "Something an invented data analyst at a grocery store made, on their page: a chart of how the weather changes ice cream sales.",
        message: "Ice cream and warm weeks",
      }),
    },
    {
      id: "count",
      imageUrl: picture("stock-count"),
      line: t({
        description: "Under “A faster stock count”, somebody's own work on their page.",
        message: "A sheet that took the clipboard’s place",
      }),
      title: t({
        description: "Something an invented data analyst at a grocery store made, on their page.",
        message: "A faster stock count",
      }),
    },
  ];
}

function useSkills(pictures: PublicPerson["skills"][number]["pictures"]): PublicPerson["skills"] {
  const t = useExtracted("personDemo");
  const locale = useAppLocale();

  const typed = {
    brands: [],
    courseLevel: null,
    lessons: null,
    level: null,
    pictures: [],
    targetLanguage: null,
    test: null,
  };

  return [
    {
      ...typed,
      courseLevel: "intermediate",
      id: "sql",
      name: "SQL",
      pictures: pictures.slice(0, 2),
      test: { questions: 20, testedOn: "2026-11-20" },
    },
    {
      ...typed,
      courseLevel: "beginner",
      id: "statistics",
      name: t({ description: "Something somebody can do, on their page.", message: "Statistics" }),
      pictures: pictures.slice(1, 2),
      test: { questions: 20, testedOn: "2026-09-08" },
    },
    {
      ...typed,
      id: "language",
      level: "B1",
      name: null,
      targetLanguage: getExampleTargetLanguage(locale),
      test: { questions: 16, testedOn: "2026-06-12" },
    },
    {
      ...typed,
      id: "charts",
      lessons: { count: 14, finishedOn: "2026-12-04" },
      name: t({
        description: "Something somebody can do, on their page: drawing charts from numbers.",
        message: "Charts people can read",
      }),
    },
    {
      ...typed,
      brands: [SHOP],
      id: "count",
      name: t({
        description: "Something somebody can do, on their page: counting what a store has.",
        message: "Stock counts",
      }),
    },
  ];
}

function useInterests(): PublicPerson["interests"] {
  const t = useExtracted("personDemo");
  const own = { line: null, product: null };

  return [
    {
      ...own,
      id: "read",
      title: t({ description: "What somebody likes to read.", message: "Detective novels" }),
      verb: "read",
    },
    {
      ...own,
      id: "listen",
      title: t({ description: "What somebody likes to listen to.", message: "Old jazz records" }),
      verb: "listen",
    },
    {
      ...own,
      id: "play",
      title: t({ description: "What somebody likes to play.", message: "Chess in the park" }),
      verb: "play",
    },
    {
      ...own,
      id: "do",
      title: t({ description: "What somebody likes to do.", message: "Baking bread on Sundays" }),
      verb: "do",
    },
  ];
}

/** Somebody who changed careers, as the public site's pictures tell it: from a shop's floor to its numbers. */
export function useExamplePerson(name: string): PublicPerson {
  const t = useExtracted("personDemo");
  const projects = useProjects();

  const pictures = projects.map(({ id, imageUrl, title }) => ({
    id,
    imageUrl: imageUrl ?? "",
    title,
  }));

  const username = t({
    description:
      "The example person's username in the address of their page, made from the name you gave “Sam Rivera”: lowercase letters without accents, no spaces.",
    message: "samrivera",
  });

  const analyst = t({ description: "A job somebody has.", message: "Data analyst" });
  const role = { ended: null, isConfirmed: false, isCurrent: false, projects: [] };

  return {
    addresses: {
      page: { label: `zoonk.com/@${username}`, url: `https://www.zoonk.com/@${username}` },
      site: null,
    },
    belt: { color: "blue", level: 8 },
    contact: null,
    experience: [
      {
        brand: SHOP,
        kind: "work",
        name: SHOP.name,
        roles: [
          {
            ...role,
            id: "analyst",
            isConfirmed: true,
            isCurrent: true,
            line: t({
              description: "What an invented data analyst at a grocery store says of their job.",
              message: "Finds out what sells where, and why.",
            }),
            projects: pictures,
            started: { month: null, year: YEAR.job },
            title: analyst,
          },
          {
            ...role,
            ended: { month: null, year: YEAR.job },
            id: "manager",
            isConfirmed: true,
            line: t({
              description:
                "What somebody who ran a grocery store's evening shift says of that job.",
              message: "Ran the evening team and the stock count.",
            }),
            started: { month: null, year: YEAR.collegeEnd },
            title: t({ description: "A job somebody had in a store.", message: "Shift manager" }),
          },
        ],
      },
      {
        brand: null,
        kind: "school",
        name: "Corvale College",
        roles: [
          {
            ...role,
            ended: { month: null, year: YEAR.collegeEnd },
            id: "retail",
            line: null,
            started: { month: null, year: YEAR.college },
            title: t({
              description: "What somebody studied: running a store.",
              message: "Retail management",
            }),
          },
        ],
      },
    ],
    interests: useInterests(),
    isSearchable: true,
    isVerified: false,
    language: "en",
    line: t({
      description: "What an invented data analyst at a grocery store says about themselves.",
      message: "I work out why shelves go empty.",
    }),
    links: [
      { network: null, url: "https://example.com" },
      { network: "linkedin", url: "https://www.linkedin.com/in/example" },
      { network: "github", url: "https://github.com/example" },
    ],
    name,
    now: { brand: SHOP, placeName: SHOP.name, title: analyst },
    photoUrl: null,
    place: null,
    projects,
    skills: useSkills(pictures),
    username,
  };
}

/** The skill the site opens, with what its test covered. */
export function useExampleSkill(person: PublicPerson): PublicSkill {
  const t = useExtracted("personDemo");
  const [skill] = person.skills;

  if (!skill) {
    throw new Error("The example person has no skill");
  }

  return {
    ...skill,
    person,
    projects: [],
    roles: [],
    topics: [
      t({ description: "What a test of SQL covered.", message: "Joining tables" }),
      t({ description: "What a test of SQL covered.", message: "Grouping and totals" }),
      t({ description: "What a test of SQL covered.", message: "Queries inside queries" }),
      t({ description: "What a test of SQL covered.", message: "Dates and gaps" }),
    ],
  };
}
