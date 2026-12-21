import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type WriteLessonDraftParams } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";

/**
 * A production plan (11 Dec 2026) that walks a guitar's open strings from the thickest. Its draft
 * titled screens "Third string: D" and "Fifth string: B" and numbered its diagram's strings 1 to 6
 * from the thickest, while guitarists number them from the thinnest: string 3 is G and string 5 is A.
 */
export const OPEN_STRINGS_LESSON: Pick<
  WriteLessonDraftParams,
  "chapterTitle" | "courseTitle" | "language" | "level"
> & { spec: LessonSpec } = {
  chapterTitle: "Notes on the guitar fretboard",
  courseTitle: "Music theory",
  language: "en",
  level: "beginner",
  spec: {
    canDo: "Name the note each guitar string plays without being held down",
    description:
      "Learn the six open-string notes in standard tuning so you can find the string a guitar guide names.",
    estimatedMinutes: 4,
    screens: [
      {
        activityTemplate: null,
        brief:
          "Andre follows a guitar video, but the player names a note instead of pointing to a string. How can he find the right string?",
        kind: "hook",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Plucking different strings without holding them down gives you different starting sounds. Standard tuning is the usual set of starting notes assigned to the six strings.",
        kind: "explanation",
        skills: [0],
        visual:
          "A front-facing guitar neck with all six strings clearly separated, their thicknesses visibly decreasing from left to right; the outer strings are labeled “thickest” and “thinnest,” with no note names.",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "In standard tuning, what will a tuner display when you pluck the thickest string, then the thinnest? Options: “One letter twice” (correct) and “Two different letters” (tempting because the sounds are so different); reveal the answer immediately.",
        kind: "guess",
        skills: [0],
        visual:
          "A front-facing guitar neck with all six strings clearly separated, their thicknesses visibly decreasing from left to right; the outer strings are labeled “thickest” and “thinnest,” with no note names.",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "Both outside strings are named E: the thickest gives the lowest sound, while the thinnest gives the highest. Different-sounding notes can share a letter name.",
        kind: "explanation",
        skills: [0],
        visual:
          "A front-facing guitar neck with six strings decreasing in thickness from left to right; the thickest is labeled “E — lowest sound,” the thinnest “E — highest sound,” and the four inner strings have no labels.",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "The next string after the thickest E is A. To find open A, start at the thickest string and move inward by one string.",
        kind: "explanation",
        skills: [0],
        visual:
          "A front-facing guitar neck with six strings decreasing in thickness from left to right; the first two strings are labeled “E — lowest sound” and “A,” the thinnest is labeled “E — highest sound,” and the other three strings have no labels.",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "The third string from the thickest side is D. Moving inward from the thickest string now gives E, A, D.",
        kind: "explanation",
        skills: [0],
        visual:
          "A front-facing guitar neck with six strings decreasing in thickness from left to right; the first three strings are labeled “E — lowest sound,” “A,” and “D,” the thinnest is labeled “E — highest sound,” and the remaining two strings have no labels.",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "A pick points to the third string counted from the thinnest side; someone calls it D. Ask whether that identification is correct: “Incorrect” is right, while “Correct” tempts learners who remembered third but forgot which end to count from.",
        kind: "check",
        skills: [0],
        visual:
          "A front-facing guitar neck with six strings visibly decreasing in thickness from left to right, its ends labeled “thickest” and “thinnest”; a pick points to the fourth string from the thickest side, with no note names shown.",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "The fourth string from the thickest side is G, immediately after D. The sequence so far is E, A, D, G.",
        kind: "explanation",
        skills: [0],
        visual:
          "A front-facing guitar neck with six strings decreasing in thickness from left to right; the first four strings are labeled “E — lowest sound,” “A,” “D,” and “G,” the thinnest is labeled “E — highest sound,” and the remaining string has no label.",
        visualKind: "picture",
      },
      {
        activityTemplate: "labeledDiagram",
        brief:
          "The second-thinnest string is B, immediately before the highest E. Show an explorable six-string diagram labeled, from thickest to thinnest, E (lowest sound), A, D, G, B, E (highest sound).",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "template",
      },
      {
        activityTemplate: null,
        brief:
          "You reach for the second-thinnest string when a guide asks for A; which way should you move to reach A? Options: “Toward thicker strings” (correct) and “Toward thinner strings” (tempting when the sequence is reversed).",
        kind: "check",
        skills: [0],
        visual:
          "A front-facing guitar neck with six strings visibly decreasing in thickness from left to right, its ends labeled “thickest” and “thinnest”; a pick points to the second-thinnest string, with no note names shown.",
        visualKind: "picture",
      },
      {
        activityTemplate: "labeledDiagram",
        brief:
          "Have the learner label all six strings: E (lowest sound), A, D, G, B, E (highest sound), from thickest to thinnest. Feedback addresses reversing the sequence or swapping the two E labels.",
        kind: "activity",
        skills: [0],
        visual:
          "A front-facing guitar neck with six clearly separated strings decreasing in thickness from left to right and no words embedded in the picture; numbered markers identify each string from thickest to thinnest.",
        visualKind: "template",
      },
      {
        activityTemplate: null,
        brief:
          "You are checking your guitar with a tuner that asks you to select a target note; you pluck the second-thickest string without holding it down. Which target should you select for standard tuning: A (correct), B (reversing the order), or E (using the neighboring outer string)?",
        kind: "application",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
    ],
    skills: [
      {
        description:
          "Identify each string’s open note in standard tuning by its position from the thickest or thinnest string.",
        example: "From thickest to thinnest, the open-string notes are E, A, D, G, B, E.",
        hard: false,
        name: "Identify open-string notes",
        topic: "Open-string notes",
        useCase: "Find the string named in a guitar tutorial or choose its target note on a tuner.",
      },
    ],
    title: "Open-string notes",
  },
};
