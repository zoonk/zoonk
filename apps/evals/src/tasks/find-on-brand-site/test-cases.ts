import { type TestCase } from "@/lib/types";
import { type FindOnBrandSiteParams } from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { BRAND_SITES } from "../_fixtures/brand-sites";
import { type FindOnBrandSiteExpected } from "./task";

type SiteCase = TestCase<FindOnBrandSiteExpected, FindOnBrandSiteParams>;

const STUDY_APP = {
  domain: "quillstudy.example",
  pages: `# https://quillstudy.example/
Quill | Study for anything
Tell Quill your exam and get a plan for today.
Features
Study plan
The next few lessons, always ready.
Mock exams
The real exam's sections and clock.
Flashcards
Cards made from your own notes.
Quill Pro
Unlimited mock exams for $9 a month.
Download the app`,
};

const FOR_SCHOOLS = {
  domain: "quillstudy.example",
  pages: `# https://schools.quillstudy.example/
Quill for Schools
Give every class a study plan, and see who needs help.
Class reports
See which topics a class keeps missing.
Assignments
Send a lesson to the whole class.
Works with Google Classroom and Canvas.
Talk to us`,
};

const QUILL = { line: "An app that plans what to study for an exam.", name: "Quill" };

export const TEST_CASES: SiteCase[] = [
  {
    expectations:
      "The app is the one product. Its study plan, mock exams, flashcards and plan aren't.",
    expected: { names: ["Quill"] },
    id: "en-app-with-many-features",
    userInput: { ...STUDY_APP, known: [], languages: ["en", "pt"] },
  },
  {
    expectations:
      "The site's own product, and none of its parts nor the tools of other companies it works with.",
    expected: { names: ["Quill for Schools"] },
    id: "en-second-site-for-other-customers",
    userInput: { ...FOR_SCHOOLS, known: [QUILL], languages: ["en", "ja"] },
  },
  {
    expectations: "Everything here is on the page already, so nothing is new.",
    expected: { names: [] },
    id: "en-first-site-read-again",
    userInput: { ...STUDY_APP, known: [QUILL], languages: ["en"] },
  },
  {
    expectations: "The two kilns are known. The app and the classes can be had on their own.",
    expected: { names: ["Kiln Log", "Workshops"] },
    id: "en-shop-with-some-known",
    userInput: {
      ...BRAND_SITES.kiln,
      known: [
        { line: "A tabletop kiln for test tiles and small cups.", name: "The Wren" },
        { line: "A front-loading kiln for mugs and plates.", name: "The Heron" },
      ],
      languages: ["en", "de"],
    },
  },
  {
    expectations: "Each game is a product, with a line in natural Brazilian Portuguese.",
    expected: { names: ["Tide & Tinder", "The Quiet Heist", "Moth Market"] },
    id: "pt-game-studio-with-nothing-known",
    userInput: { ...BRAND_SITES.gameStudio, known: [], languages: ["pt"] },
  },
];
