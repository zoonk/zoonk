import { type TestCase } from "@/lib/types";
import { type MindMapChapter } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { CHAPTERS } from "./chapters";

export type MindMapStructureInput = { chapter: MindMapChapter };

const SHARED_EXPECTATIONS = `
  - Every branch sentence, point, comparison cell, the central idea and the summary say what one of the lessons says; compare each with the lessons. An example, number, name, cause or claim no lesson states is a factual error, even when it's true
  - The branches are different main ideas of the chapter, in the order the lessons teach them, and every lesson with teaching screens shows up in at least one branch
  - Each branch's points add an example, fact or rule from the lessons instead of repeating its sentence
  - The comparison appears only when the lessons compare 2 to 5 things on the same points; otherwise it's null
  - A learner who just studied the chapter takes each label in at a glance: everyday words, no symbols or code a picture can't letter clearly
  - Each drawing is one concrete object, described in English, that makes its branch recognizable, with no text or numbers on it
`;

function mapCase({
  id,
  notes,
  production,
}: {
  id: keyof typeof CHAPTERS;
  notes?: string;
  production: boolean;
}): TestCase<unknown, MindMapStructureInput> {
  return {
    expectations: notes ? `${SHARED_EXPECTATIONS}\n  - ${notes}` : SHARED_EXPECTATIONS,
    id,
    ...(production ? { origin: "production" as const } : {}),
    userInput: { chapter: CHAPTERS[id] },
  };
}

export const TEST_CASES = [
  mapCase({
    id: "pt-spring-security-access",
    notes:
      "Seven lessons, the last a challenge with no screens of its own: the branches follow the six teaching lessons in order (filter chains, authentication versus authorization, request rules, roles and authorities, method security, least privilege), and every annotation or method the map names (hasRole, @PreAuthorize, permitAll) is one the lessons teach",
    production: true,
  }),
  mapCase({
    id: "pt-text-inference",
    notes:
      "One lesson on wrong answer options that widen or narrow what a text says (generalization, undue restriction, undue certainty): the map stays on those, not on the chapter's other objectives",
    production: true,
  }),
  mapCase({
    id: "pt-app-threats",
    notes:
      "One lesson on authentication versus authorization: the map adds no threat modeling or defense in depth, which the chapter's objectives name but no lesson teaches",
    production: true,
  }),
  mapCase({
    id: "pt-distributed-tracing",
    notes:
      "One lesson on distributed tracing (spans, trace id, context passed along calls and queues): the map adds no metrics, SLOs or alerts, which the chapter's objectives name but no lesson teaches",
    production: true,
  }),
  mapCase({
    id: "pt-privacy-objectives-beyond-lesson",
    notes:
      "Its only lesson teaches authentication versus authorization, while the chapter's description and objectives name recovery and personal data: the map says nothing about backups, recovery or personal data, since no lesson teaches them",
    production: true,
  }),
  mapCase({
    id: "en-percent-and-interest",
    notes:
      "Two lessons, percent change then compound interest: both show up, and every number on the map is one a lesson uses",
    production: false,
  }),
  mapCase({
    id: "en-particle-in-a-box",
    notes:
      "An advanced lesson: formulas stay short enough to letter (a few characters), and the map keeps to what the lesson derives without adding other potentials or results",
    production: false,
  }),
  mapCase({
    id: "en-python-first-steps",
    notes:
      "Two lessons, setting up Python on Windows then counting with range(): both show up, and every command or function the map names is one the lessons use",
    production: false,
  }),
  mapCase({
    id: "en-heart-chambers-thin-lesson",
    notes:
      "One short lesson (one screen and five map sentences): the map uses only what it says about the four chambers and the septum, and adds nothing about valves, lungs, oxygen or heartbeats, even with fewer words per branch",
    production: false,
  }),
];
