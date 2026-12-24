import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";

/**
 * The guitar lesson's first draft as published (11 Dec 2026), written from a plan that put the
 * ringing length between the tuning pegs and the body, and the first review of it.
 */
export const GUITAR_FRETS_FIRST_DRAFT: WrittenLesson = {
  screens: [
    {
      image: null,
      kind: "hookText",
      text: "Trevor plucks one guitar string, then holds it against the neck and plucks it again. A different sound comes out. How can one string make two different notes?",
      visual: null,
    },
    {
      everydayExample: null,
      explore: null,
      image: {
        alt: "A guitar with its thickest string highlighted as low E, and an arrow along the whole string from the tuning pegs to the body marked length that rings.",
        prompt:
          "An angled view of a whole acoustic guitar. Its thickest string is highlighted and labeled “low E.” A double-ended arrow runs along that string, from its support near the tuning pegs to where it attaches on the body, labeled “length that rings.”",
      },
      kind: "explanation",
      text: "Pluck the thickest string without holding it down, and the whole string shakes. It rings from the end near the tuning pegs, the knobs at the top, to where it's tied on the body. Guitarists call it the low E string.",
      title: "The whole string rings",
      visual: null,
    },
    {
      image: {
        alt: "A fingertip presses the thickest guitar string just behind the first metal strip by the tuning pegs, while another hand waits to pluck it.",
        prompt:
          "An angled view of a guitar with its thickest string highlighted. A fingertip presses that string just behind the first metal strip nearest the tuning pegs. Another hand waits above the body, ready to pluck the same string. No vibration arrows and no labels.",
      },
      kind: "hookGuess",
      options: [
        { isCorrect: false, text: "A lower note" },
        { isCorrect: true, text: "A higher note" },
        { isCorrect: false, text: "The same note" },
      ],
      question:
        "Now you hold this string firmly against the neck near the tuning pegs. Then you pluck it just as gently as before. What sound do you get?",
      reveal: "You get a higher note than before.",
      visual: null,
    },
    {
      everydayExample:
        "Hang a ruler off the edge of a desk and flick it: the less of it that sticks out, the higher it buzzes.",
      explore: null,
      image: {
        alt: "A finger holds the thickest string down near the tuning pegs, and only the string from there to the body is highlighted as the shorter length that rings.",
        prompt:
          "An angled view of a whole guitar. A fingertip presses the thickest string just behind the first metal strip nearest the tuning pegs. Only the string from that strip to its attachment on the body is highlighted, with an arrow along it labeled “shorter length that rings.”",
      },
      kind: "explanation",
      text: "When you hold the string down, only the part from your finger to the body can shake. A shorter ringing part gives a higher note. Pressing harder doesn't make the note deeper, because the length that rings is what changes the sound.",
      title: "Shorter string, higher note",
      visual: null,
    },
    {
      everydayExample: null,
      explore: {
        content:
          '{"fields": {"target": {"kind": "notes", "notes": ["E2"]}, "instruments": ["guitar"]}}',
        template: "keyboardFretboard",
      },
      image: null,
      kind: "explanation",
      text: "A string you pluck without holding it down is called an **open string**. Play the open low E string in the model and listen. That's the starting sound you'll change next.",
      title: "The string on its own",
      visual: null,
    },
    {
      everydayExample: null,
      explore: null,
      image: {
        alt: "Close-up of a guitar neck: a fingertip presses the thickest string just on the tuning-peg side of the first metal strip, labeled first fret.",
        prompt:
          "A close-up of a guitar neck near the tuning pegs, with all six strings visible and the thickest one highlighted. The first metal strip is labeled “first fret.” A fingertip presses the thickest string right on the tuning-peg side of that strip. Arrows mark “toward tuning pegs” and “toward guitar body.”",
      },
      kind: "explanation",
      text: "Thin metal strips cross the guitar's neck. Each one is called a **fret**. To play at the first fret, press the string just behind the first strip, on the side toward the pegs. Keep your fingertip close to the strip, not on top of it.",
      title: "Where to press",
      visual: null,
    },
    {
      image: {
        alt: "Close-up of a guitar neck: a fingertip presses the thickest string just on the tuning-peg side of the first metal strip, labeled first fret.",
        prompt:
          "A close-up of a guitar neck near the tuning pegs, with all six strings visible and the thickest one highlighted. The first metal strip is labeled “first fret.” A fingertip presses the thickest string right on the tuning-peg side of that strip. Arrows mark “toward tuning pegs” and “toward guitar body.”",
      },
      kind: "workedExample",
      problem: "Play two different notes on the low E string, plucking just as gently both times.",
      result:
        "The second note is higher than the first, even though you plucked just as gently. One string gave you two notes.",
      steps: [
        {
          math: null,
          text: "First, leave the low E string open and pluck it. The whole string rings, so you hear its full, low sound.",
        },
        {
          math: null,
          text: "Next, press the same string just behind the first fret, on the side toward the tuning pegs. Keep your fingertip close to the metal strip.",
        },
        {
          math: null,
          text: "Keep pressing and pluck the same string again, just as gently. Now only the part from your finger to the body rings, so that part is shorter.",
        },
      ],
      title: "Two notes on one string",
      visual: null,
    },
    {
      content:
        '{"check": {"kind": "interaction", "explanation": "The first fret of the same thickest string plays the note called F. Pressing there shortens the part that rings, so the sound goes up from the open E. A different string starts from a different open sound, so it isn\'t the same string\'s next note."}, "fields": {"start": {"kind": "notes", "notes": ["E2"]}, "target": {"kind": "notes", "notes": ["F2"]}, "instruments": ["guitar"]}, "opening": "Your riff starts on the open low E string. The next note is a little higher.", "prompt": "Play the first fret of low E."}',
      kind: "activity",
      template: "keyboardFretboard",
    },
    {
      basis: {
        quote:
          "To play at the first fret, press the string just behind the first strip, on the side toward the pegs.",
        screen: 5,
      },
      context: null,
      image: {
        alt: "A fingertip sits right on top of the first metal strip, labeled first fret, on the thickest string, with arrows toward the tuning pegs and the body.",
        parts: null,
        prompt:
          "A close-up of the first metal strip on a guitar neck, labeled “first fret.” A fingertip sits centered directly on top of that strip, pressing the thickest string. Arrows mark “toward tuning pegs” and “toward guitar body.” No mark shows where the finger should go.",
      },
      kind: "check",
      options: [
        {
          isCorrect: false,
          picture: null,
          reason:
            "Past the strip, your finger lands in the next space, which plays a different, higher note. It's tempting because the fret seems to be ahead of the strip.",
          text: "A little toward the guitar body",
        },
        {
          isCorrect: true,
          picture: null,
          reason:
            "The first fret is played just behind the first strip, on the pegs' side. That spot still leaves the shorter length ringing to the body.",
          text: "A little toward the tuning pegs",
        },
        {
          isCorrect: false,
          picture: null,
          reason:
            "Right on top of the strip, the string doesn't press down cleanly. Your fingertip goes close to the strip, not on it.",
          text: "Nowhere, it stays on the strip",
        },
      ],
      question: "To play the low E string at the first fret, which way should this fingertip move?",
      standsAlone: false,
      visual: null,
    },
    {
      content:
        '{"check": {"kind": "interaction", "explanation": "Letting go of the first fret makes the low E an open string again. Its whole length rings, so the sound drops back from F to the lower E without changing strings."}, "fields": {"start": {"kind": "notes", "notes": ["F2"]}, "target": {"kind": "notes", "notes": ["E2"]}, "instruments": ["guitar"]}, "opening": "Your riff has just played the first fret of the low E string. Now it goes back down.", "prompt": "Play the open low E string."}',
      kind: "activity",
      template: "keyboardFretboard",
    },
  ],
  summary: {
    ideas: [
      {
        label: "Open string",
        text: "A string you pluck without holding it down is an open string, and its whole length rings from the tuning pegs to the body.",
      },
      {
        label: "Shorter length, higher note",
        text: "Holding a string down makes the part that rings shorter, and a shorter ringing part gives a higher note, not pressing harder.",
      },
      {
        label: "Frets on the neck",
        text: "The metal strips across the neck are frets, and to play at the first fret you press just behind the first strip, toward the pegs.",
      },
      {
        label: "Two notes, one string",
        text: "Plucking the low E string open and then at its first fret gives two notes, and the second one is higher.",
      },
    ],
    shape: "hub",
  },
};

export const GUITAR_FRETS_FIRST_REVIEW = [
  {
    problem:
      "“The whole string shakes” and “It rings from the end near the tuning pegs ... to where it's tied on the body” identify the wrong vibrating length. The image, screens 7 and 10, and the summary repeat this misconception. An open string's note-producing length does not extend from its tuning peg to its attachment point. Fix: Explain that the open string's vibrating length runs from the nut (the support near the tuning pegs) to the bridge saddle on the body. Draw the arrow between those supports, not the string's attachment points, and update the repeated explanations and summary.",
    screen: 1,
    source: "review",
  },
  {
    problem:
      "“Only the part from your finger to the body can shake” gives the wrong endpoint for a fretted string. The image also extends the highlighted length “to its attachment on the body.” Screen 7 repeats “from your finger to the body.” The finger presses behind the fret; the fret itself sets the vibrating endpoint. Fix: Say that pressing behind the first fret holds the string against that fret, so the note-producing length runs from the first fret to the bridge saddle. Use those endpoints in the image and in screen 7.",
    screen: 3,
    source: "review",
  },
] as const;
