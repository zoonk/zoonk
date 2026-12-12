import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type WriteLessonDraftParams } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";

/**
 * A production plan (11 Dec 2026) whose briefs and pictures put an open guitar string's ringing
 * length between the tuning pegs and where it's tied on the body, and a held string's between the
 * finger and the body. It rings from the nut to the saddle, and from the fret to the saddle. Three
 * drafts copied the error and the lesson was set aside.
 */
export const GUITAR_FRETS_LESSON: Pick<
  WriteLessonDraftParams,
  "chapterTitle" | "courseTitle" | "language" | "level"
> & { spec: LessonSpec } = {
  chapterTitle: "Notes on the guitar fretboard",
  courseTitle: "Music theory",
  language: "en",
  level: "beginner",
  spec: {
    canDo: "Play two different notes on the same guitar string",
    description:
      "Play the thickest guitar string with and without pressing it down to hear how its sound changes.",
    estimatedMinutes: 4,
    screens: [
      {
        activityTemplate: null,
        brief:
          "Trevor plucks a guitar string, then holds it against the neck and plucks again; a different sound comes out. How can one string make two different notes?",
        kind: "hook",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Plucking the thickest string—the low E string—without holding it down lets its full length ring. Show the length that moves, from the end near the tuning pegs to where the string attaches on the body.",
        kind: "explanation",
        skills: [0],
        visual:
          "An angled view of a whole guitar with its thickest string highlighted and labeled “low E”; a double-ended arrow follows that string from its support near the tuning pegs to its attachment on the body, labeled “length that rings.”",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "What will happen if you hold this string firmly against the neck near the tuning pegs and pluck just as gently? Options: “A higher note” (correct), “A lower note” (tempting), “The same note.”",
        kind: "guess",
        skills: [0],
        visual:
          "An angled view of a guitar with the thickest string highlighted; a fingertip presses it just behind the first metal strip nearest the tuning pegs, while another hand is ready to pluck that string above the body; no vibration arrows or answer labels.",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "Holding the string down makes the part that rings shorter, so the note becomes higher. The added pressure does not make a deeper note: the shorter ringing length decides the change.",
        kind: "explanation",
        skills: [0],
        visual:
          "An angled view of a whole guitar with a fingertip pressing the thickest string just behind the first metal strip nearest the tuning pegs; highlight only the string from that strip to its attachment on the body, with an arrow labeled “shorter length that rings.”",
        visualKind: "picture",
      },
      {
        activityTemplate: "keyboardFretboard",
        brief:
          "A string played without holding it down is called an open string. Show a guitar-only model with the open low E selected and playable so the learner can hear its starting sound.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "template",
      },
      {
        activityTemplate: null,
        brief:
          "The metal strips across the neck are frets; to play at the first fret, press the string just behind the first strip nearest the tuning pegs. Place your fingertip close to the strip, not on top of it.",
        kind: "explanation",
        skills: [0],
        visual:
          "A close-up of the guitar neck near the tuning pegs, with all six strings visible and the thickest string highlighted; label the first metal strip “first fret,” show a fingertip pressing immediately on its tuning-peg side, and mark the directions “toward tuning pegs” and “toward guitar body.”",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "Demonstrate one move at a time: leave the low E string open and pluck; press just behind its first fret; keep pressing and pluck the same string again. The second note is higher, even with an equally gentle pluck.",
        kind: "workedExample",
        skills: [0],
        visual:
          "A close-up of the guitar neck near the tuning pegs, with all six strings visible and the thickest string highlighted; label the first metal strip “first fret,” show a fingertip pressing immediately on its tuning-peg side, and mark the directions “toward tuning pegs” and “toward guitar body.”",
        visualKind: "picture",
      },
      {
        activityTemplate: "keyboardFretboard",
        brief:
          "Use a guitar-only model starting with open low E selected and sounded; ask the learner to change that same string to its first fret and hear the new note. Set start to E and target to F at the low E string’s first fret; feedback redirects a tap on another string.",
        kind: "activity",
        skills: [0],
        visual: null,
        visualKind: "template",
      },
      {
        activityTemplate: null,
        brief:
          "A fingertip is pressing directly on top of the first metal strip; where should it move for the position you practiced? Options: “Just behind the strip” (correct), “Past the strip toward the body” (tempting), “Leave it on the strip.”",
        kind: "check",
        skills: [0],
        visual:
          "A close-up of the first metal strip on a guitar neck with a fingertip centered directly on top of it on the thickest string; label the strip “first fret” and show the directions “toward tuning pegs” and “toward guitar body,” without indicating a correct destination.",
        visualKind: "picture",
      },
      {
        activityTemplate: "keyboardFretboard",
        brief:
          "You are making a two-note guitar part: the first-fret sound has just played, and you want the original lower sound next without changing strings. In the guitar-only model, start with F selected at the low E string’s first fret and have the learner produce open E; grade that open-string position.",
        kind: "application",
        skills: [0],
        visual: null,
        visualKind: "template",
      },
    ],
    skills: [
      {
        description:
          "Pluck an open guitar string, then press it at the first fret to produce a higher note.",
        example:
          "Play the low E string open, then press just behind its first fret and pluck it again.",
        hard: true,
        name: "Play two notes on one guitar string",
        topic: "Guitar notes and frets",
        useCase: "Begin playing a simple guitar part using two sounds on the same string.",
      },
    ],
    title: "Guitar notes and frets",
  },
};

/** What the reviewer held each of those drafts back for (screen numbers are the drafts', from 0). */
export const GUITAR_FRETS_HELD_BACK: NonNullable<WriteLessonDraftParams["heldBackProblems"]> = [
  {
    problem:
      "“The whole string shakes” and “It rings from the end near the tuning pegs ... to where it's tied on the body” identify the wrong vibrating length. The image, screens 7 and 10, and the summary repeat this misconception. An open string's note-producing length does not extend from its tuning peg to its attachment point. Fix: Explain that the open string's vibrating length runs from the nut (the support near the tuning pegs) to the bridge saddle on the body. Draw the arrow between those supports, not the string's attachment points, and update the repeated explanations and summary.",
    screen: 1,
  },
  {
    problem:
      "“Only the part from your finger to the body can shake” gives the wrong endpoint for a fretted string. The image also extends the highlighted length “to its attachment on the body.” Screen 7 repeats “from your finger to the body.” The finger presses behind the fret; the fret itself sets the vibrating endpoint. Fix: Say that pressing behind the first fret holds the string against that fret, so the note-producing length runs from the first fret to the bridge saddle. Use those endpoints in the image and in screen 7.",
    screen: 3,
  },
  {
    problem:
      "“The whole string shakes, from its support near the tuning pegs to where it's tied on at the body” gives the wrong body-side endpoint for the ringing length. The picture likewise extends “length that rings” to the string’s attachment rather than its saddle contact. Fix: Explain that the open string’s main vibrating length runs from the nut near the tuning pegs to the saddle on the body. Draw the arrow between those contact points, not to the tie or anchor.",
    screen: 1,
  },
  {
    problem:
      "“Holding the string down stops it at your finger, so only the part from there to the body shakes” incorrectly identifies the finger as the vibrating endpoint. Screen 7 repeats this with “only the part from your finger to the body rings.” On a fretted guitar, the fret—not the finger behind it—sets that endpoint. Screen 4’s picture also incorrectly ends the ringing length at the string’s attachment. Fix: In screens 4 and 7, say that pressing behind the fret holds the string against the fret, leaving the section from the fret to the saddle free to vibrate. Make screen 4’s image and alt text show those endpoints.",
    screen: 3,
  },
  {
    problem:
      "“It shakes from its end near the tuning pegs all the way to where it's fastened on the body” gives the wrong endpoints for the open string’s sounding length. The picture also extends the ringing length to the attachment point. The summary repeats this error with “it shakes from the tuning pegs to the body.” Fix: Explain and illustrate that the open string’s sounding length runs from the nut (the support near the tuning pegs) to the saddle on the bridge—not from the tuning pegs to the string’s fastening point. Use this same definition in the summary and the open-string explanations on screens 7 and 10.",
    screen: 1,
  },
  {
    problem:
      "“Your finger stops the string, so now only the part from your finger to the body shakes” incorrectly identifies the finger as the endpoint of the fretted string’s sounding length. The picture’s “from the strip to its attachment on the body” also uses the wrong body-side endpoint. Screen 7 repeats “only the part from your finger to the body rings.” Fix: Say that pressing just behind the first fret holds the string against that fret, and the sounding length runs from the fret to the bridge saddle. Draw the highlighted length between those two points and correct the repeated explanation on screen 7.",
    screen: 3,
  },
];
