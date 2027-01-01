import "server-only";
import { wordTutorSuggestions } from "@zoonk/player/questions/tutor-suggestion-words";
import { type ReviewWords } from "@zoonk/review/review-words";
import { LOCALE_LABELS } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { getAppLocale } from "../i18n/locale";

/** What each changed text is, over it. */
async function getPartWords(): Promise<ReviewWords["parts"]> {
  const t = await getExtracted();

  return {
    alt: t({
      description:
        "Over what a screen reader says about a lesson's picture, for people who can't see it.",
      message: "Read aloud to people who can’t see the picture",
    }),
    applicantsKnow: t("What applicants already know"),
    applyUrl: t("Apply link"),
    audience: t("Who can open it"),
    brandTopic: t({
      description:
        "In a change to a company's page: what its courses are grouped by, such as “Exams”.",
      message: "Topic",
    }),
    canDo: t({
      description: "In a change to a course: what someone who finishes it is able to do.",
      message: "What people learn to do",
    }),
    chapter: t("Chapter"),
    closesOn: t("Last day to apply"),
    color: t("Color"),
    course: t({
      description: "[lesson-course] A company's course of lessons.",
      id: "lessonCourse",
      message: "Course",
    }),
    cover: t({
      description:
        "In a change to a company's page: the small picture beside a lesson's title in the list of lessons.",
      message: "Cover",
    }),
    customersKnow: t("What customers already know"),
    description: t("Description"),
    drawing: t({
      description: "In a change to a lesson: what was asked for when its picture was drawn.",
      message: "What the picture was asked to show",
    }),
    employment: t({ description: "Whether a job is full time or part time.", message: "Hours" }),
    example: t("Example answer"),
    explorer: t("Something to play with"),
    highlight: t({
      description: "In a change to a lesson: a sentence of a screen that's framed or underlined.",
      message: "Highlighted",
    }),
    kind: t({
      description: "Over who a company's lesson is for: “People deciding” or “People who have it”.",
      message: "Who it’s for",
    }),
    language: t({
      description: "[language-label] The language something is in.",
      message: "Language",
    }),
    lesson: t({
      description: "In a change to a practice question: the lesson it practices.",
      message: "Lesson",
    }),
    line: t({
      description: "In a change to a company's page: the line under its name or a course's title.",
      message: "Line",
    }),
    name: t({
      description: "[item-name] The name of a company or something it has.",
      id: "itemName",
      message: "Name",
    }),
    needs: t("What people need first"),
    origin: t({ description: "Where a document comes from, such as a website.", message: "From" }),
    original: t({
      description:
        "In a change that adds a lesson to a company's page: the lesson it says in one more language.",
      message: "Translates",
    }),
    pay: t({ description: "[job-pay] What a job pays.", message: "Pay" }),
    payCurrency: t("Currency"),
    payMax: t({ description: "The most a job pays.", message: "Pay, up to" }),
    payMin: t({ description: "The least a job pays.", message: "Pay, from" }),
    payPeriod: t({
      description: "What a job's pay is for: an hour, a month or a year.",
      message: "Paid by",
    }),
    place: t({ description: "Where a job is, such as a city.", message: "Place" }),
    postedOn: t({ description: "The day a company published a job.", message: "Posted on" }),
    problem: t({
      description: "In a change that adds a course: what customers struggle with that it answers.",
      message: "Answers",
    }),
    product: t("Product"),
    question: t({
      description:
        "The question a company's page asks its visitors, such as “What do you want to do with Marlowick?”.",
      message: "Your page’s question",
    }),
    source: t({
      description: "In a change to a lesson: where what a screen says comes from.",
      message: "Source",
    }),
    status: t({ description: "Whether a job is open or closed.", message: "Status" }),
    suggestion: t({
      description:
        "In a change to a lesson: the button someone taps for this answer, such as “Explain it more simply”.",
      message: "When someone taps",
    }),
    team: t({ description: "The team a job is in, such as Support.", message: "Team" }),
    title: t("Title"),
    topic: t("Topic"),
    website: t("Website"),
    workMode: t({
      description: "Whether a job is at the company's place, from home or both.",
      message: "On site or remote",
    }),
  };
}

/** For a change of what a company's page wears. */
async function getLookWords(): Promise<ReviewWords["look"]> {
  const t = await getExtracted();

  return {
    action: t("Continue"),
    after: t({
      description: "Over how a company's page will look, above how it looks now.",
      message: "New",
    }),
    before: t({ description: "Over how a company's page looked.", message: "Before" }),
    dark: t({
      description:
        "Turns to the colors a company's page has on devices in dark mode, to see and change them.",
      message: "Dark mode colors",
    }),
    faces: {
      mono: t({
        description: "[typeface] Letters that are all as wide, like a typewriter's.",
        message: "Typewriter",
      }),
      sans: t({ description: "[typeface] Simple letters, like most screens.", message: "Plain" }),
      serif: t({ description: "[typeface] Letters like a printed book's.", message: "Bookish" }),
    },
    now: t({ description: "Over how a company's page looks today.", message: "Now" }),
    ours: t("The look every new page starts with"),
    said: (facts) =>
      t({
        description:
          "Read aloud to someone who can't see a sample of a company's page. The colors are like “#1f6b57” and the typefaces like “Georgia”.",
        message:
          "Page {page}, text {text}, button {button}. Titles in {titleFace}, the rest in {wordFace}.",
        values: facts,
      }),
    title: t("Your colors and typeface"),
  };
}

/** What a company's team reads about its changes, on zoonk.com and in its dashboard alike. */
export async function getReviewWords(): Promise<ReviewWords> {
  const t = await getExtracted();
  const suggestions = await wordTutorSuggestions(await getAppLocale());

  return {
    answers: {
      added: t("Now a right answer"),
      is: t("Right answer"),
      removed: t("No longer a right answer"),
    },
    drawing: t("A picture for this is still being drawn."),
    drawingFailed: t("A picture for this couldn’t be drawn, so this change can’t be published."),
    forgotten: t("Deletes what Zoonk’s AI explained here for answers people typed."),
    ideas: t("Ideas in this lesson"),
    languages: LOCALE_LABELS,
    lists: {
      about: t("About the job"),
      asks: t({
        description:
          "[job-asks-company] Over what a company asks of whoever takes its job, read by the company.",
        id: "jobAsksCompany",
        message: "You ask for",
      }),
      chapters: t({
        description: "[course-chapters] Names the part of a course a company's change is in.",
        message: "Chapters",
      }),
      company: t({
        description: "Over what a company says of itself, at the end of its job.",
        message: "About the company",
      }),
      courses: t("Courses"),
      does: t("What you’ll do"),
      languages: t({
        description: "[language-list] The languages a company's page is in.",
        id: "languageList",
        message: "Languages",
      }),
      lessons: t("Lessons"),
      links: t({
        description: "In a change to a company's page: its pages on social networks.",
        message: "Social links",
      }),
      offers: t({
        description:
          "[job-offers] Over what a company gives whoever takes its job, read by the company.",
        message: "What they get",
      }),
      plus: t({
        description: "Over what helps to get a job and isn't required.",
        message: "Nice to have",
      }),
      products: t("Products"),
      steps: t({
        description: "Over the steps a company takes to hire someone, in order.",
        message: "How hiring works",
      }),
      topics: t({
        description: "In a change to a company's page: what its courses are grouped by.",
        message: "Topics",
      }),
    },
    look: await getLookWords(),
    merges: { into: t("Counted together with"), out: t("No longer counted together with") },
    mistakes: {
      added: t("Now the step with the mistake"),
      is: t("The step with the mistake"),
      removed: t("No longer the step with the mistake"),
    },
    moved: t({ description: "Beside an item whose place in a list changes.", message: "Moved" }),
    newChapter: t("New chapter"),
    newMedia: {
      made: { icon: t("New icon"), picture: t("New picture"), recording: t("New recording") },
      needed: {
        icon: t("New icon to make"),
        picture: t("New picture to make"),
        recording: t("New recording to make"),
      },
    },
    ownPicture: t("The lesson’s first picture"),
    parts: await getPartWords(),
    pictures: { added: t("New picture"), removed: t("Removed picture") },
    presence: {
      archived: t("This will be deleted."),
      created: t("This is new."),
      hidden: t("Customers won’t see this on your page."),
      removed: t("This will be removed."),
      restored: t("This comes back."),
      shown: t("Customers will see this on your page."),
    },
    release: t({ description: "A new version of a company's product.", message: "New release" }),
    replacesEdit: t("You edited this lesson. Your changes will be replaced."),
    rewrites: t("Lessons to write again"),
    screenCount: (count) =>
      t({
        description: "Beside a lesson's title: how many screens it has.",
        message: "{count, plural, one {# screen} other {# screens}}",
        values: { count },
      }),
    screens: { added: t("New"), changed: t("Changed"), removed: t("Removed") },
    units: {
      brandPage: t("Your page"),
      item: t("Practice question"),
      organization: t("Company details"),
    },
    unseen: t("Part of how this works also changes."),
    values: {
      audience: { public: t("Everyone"), team: t("Only your team") },
      // copied-on-purpose: a job's page reads the same words in the browser, with a hook.
      employment: {
        contract: t({ description: "[employment] A job for a freelancer.", message: "Contract" }),
        fullTime: t({ description: "[employment] A job's hours.", message: "Full time" }),
        internship: t({ description: "[employment] A kind of job.", message: "Internship" }),
        partTime: t({ description: "[employment] A job's hours.", message: "Part time" }),
        temporary: t({ description: "[employment] A job that ends.", message: "Temporary" }),
      },
      kind: {
        howTo: t({
          description: "A lesson for people who have the company's product.",
          message: "People who have it",
        }),
        why: t({
          description: "A lesson for people deciding if they want the product.",
          message: "People deciding",
        }),
      },
      language: LOCALE_LABELS,
      origin: { github: "GitHub", site: t("Website") },
      payPeriod: { hour: t("Hour"), month: t("Month"), year: t("Year") },
      status: {
        closed: t("Closed"),
        open: t({
          description: "[job-status] A job that takes applications.",
          id: "openJob",
          message: "Open",
        }),
      },
      suggestion: Object.fromEntries(suggestions.map(({ id, label }) => [id, label])),
      topic: { culture: t("How you work"), product: t("Help with your products") },
      workMode: {
        hybrid: t({ description: "[work-mode] Some days at home.", message: "Hybrid" }),
        onSite: t({ description: "[work-mode] At the company's place.", message: "On site" }),
        remote: t({ description: "[work-mode] From home.", message: "Remote" }),
      },
    },
    words: t("Words in this lesson"),
  };
}
