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

const WORK_TOOL = {
  domain: "tallyboard.example",
  pages: `# https://tallyboard.example/
Tallyboard | Where small teams run their work
Start free
Boards
Plan the week and see who has what.
Tally Docs
Write next to the work it's about. Learn more about Tally Docs.
Pulse
Meet Pulse. It reads your team's updates and tells you what slipped.
Tally Agent
An assistant that writes tasks from your notes.
Pricing
Free, Team and Business. Every plan includes Boards, Tally Docs and Pulse.`,
};

const INSTANT_CAMERAS = {
  domain: "pocketplate.example",
  pages: `# https://pocketplate.example/
Pocketplate | Global brand site
Pocketplate is the instant camera brand of Orrin Optics.
Cameras
Point, press and hold the picture in your hand. See the P1, the P2 and the Wide.
Film
Color and monochrome film for every Pocketplate camera.
Printers
Print the photos on your phone on Pocketplate film.
Pocketplate Album
An app that scans your prints and keeps them on your phone. Free to download.
Find a store`,
};

const LATHE_MAKER = {
  domain: "corvenmachines.example",
  pages: `# https://corvenmachines.example/
Corven | Machines that make metal parts
We build turning machines for shops of every size, and milling machines for molds and dies.
Our machines
See all turning machines
See all milling machines
Corven Shopfloor
The app that shows what each machine is doing. Sign up free.
Contact us`,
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
  {
    expectations:
      "One account opens all of it, so Tallyboard is the one product, however big its parts' own pages are.",
    expected: { names: ["Tallyboard"] },
    id: "en-one-account-with-named-parts",
    userInput: { ...WORK_TOOL, known: [], languages: ["en", "pt"] },
  },
  {
    expectations: "A maker's kinds of goods and its app, never the brand's own name alone.",
    expected: { names: ["Cameras", "Film", "Printers", "Pocketplate Album"] },
    id: "en-maker-with-a-brand-site",
    userInput: { ...INSTANT_CAMERAS, known: [], languages: ["en", "ja"] },
  },
  {
    expectations:
      "Kinds of goods written small on the site start with a capital here, since each heads its own page.",
    expected: { names: ["Turning machines", "Milling machines", "Corven Shopfloor"] },
    id: "en-kinds-of-goods-written-small",
    userInput: { ...LATHE_MAKER, known: [], languages: ["en"] },
  },
  {
    expectations:
      "The clinic's services, never the clinic itself, in natural Brazilian Portuguese.",
    expected: {
      names: ["Limpeza e prevenção", "Aparelho e alinhadores", "Implantes", "Odontopediatria"],
    },
    id: "pt-clinic",
    userInput: { ...BRAND_SITES.dentist, known: [], languages: ["pt"] },
  },
  {
    expectations:
      "A first website names the company too: the short name people use, never the slogan or the legal name.",
    expected: {
      company: "Pocketplate",
      names: ["Cameras", "Film", "Printers", "Pocketplate Album app"],
    },
    id: "en-first-website-names-its-company",
    userInput: { ...INSTANT_CAMERAS, isFirst: true, known: [], languages: ["en"] },
  },
];
