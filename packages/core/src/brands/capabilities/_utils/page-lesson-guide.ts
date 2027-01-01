import { type AcademyCourseKind } from "@zoonk/db/enums";
import {
  CODE_EXAMPLE,
  HOW_TO_EXAMPLE,
  WHY_EXAMPLE,
} from "../../../content-fixes/handlers/page-course-example";
import { MAX_COMPANY_SCREENS } from "../../lessons/contract";
import { COVER_ICONS } from "../../lessons/cover-icons";
import { PAGE_LESSON_LIMITS } from "../../lessons/page-lesson-limits";

const {
  buttonWords,
  cases,
  codeLines,
  fixes,
  groups,
  guesses,
  line,
  minCases,
  minGroups,
  minScreens,
  name,
  optionWords,
  tableColumns,
  tableRows,
  title,
  why,
} = PAGE_LESSON_LIMITS;

const CAPTURE = `## Take the pictures yourself, in the real product

- **Do the whole task once, from start to finish,** and save a picture each time something new is on the screen, the finished result included. Don't write a line before you've done it: what surprised you is what the lesson is for.
- **Use a demo account with made-up names.** Never show a real customer's name, email, address, face or number.
- **One story:** the same person, the same example, from the first picture to the last.
- **The same size every time.** For a website or an app: a phone-sized window, 390 wide and about 700 tall, at 3x (in Playwright: viewport 390 x 700, deviceScaleFactor 3). If a screen has an empty middle, make the window shorter, so its words stay large.
- **A thing you can touch:** a photo from where your eyes are, in good light, close enough to see the part and the hand on it. For a movement, a silent clip of up to 10 seconds.
- **Never draw, mock up or retouch a picture.** If you can't open the product, ask the person for the pictures and say what each has to show. A step nobody can take one of is said in words, below.

Attach each one and keep the id that answers:
- With a terminal: \`npx zoonk brand upload shot.png\`. A clip needs one of its frames: \`npx zoonk brand upload fold.mp4 --still fold.png\`.
- A picture that's in this chat, or at an https address: attach_picture.
- Otherwise ask_for_pictures gives a link for the person to add them, and the ids to use.`;

const BUTTON = `content.action: { label, url } is a button of up to ${String(buttonWords)} characters, such as "Send an invoice". On the last screen it opens where someone does exactly this, with what they need already filled in when the product allows it. On another screen it opens the exact place that screen is about. Leave it out where there's nowhere real to go.`;

const DECIDE = `## Let them decide, only where most people get it wrong

${String(guesses)} guesses in a lesson at most, each right before the screen that shows its answer. Nobody is scored. A guess with an answer that's easy to see coming goes.

- In words: { "kind": "hook", content: { "variant": "guess", question, options: [{ text, isCorrect }, ...], reveal } }, with two to four options of up to ${String(optionWords)} characters, one right.
- "Which is right?": the same, with two pictures you took, one right and one with the mistake people really make: each option has picture: { attachment: id, alt }.
- Or, instead of any guess, one sort, where the result is a judgment and your own material says where each case goes: { "kind": "activity", content: { "template": "categorize", prompt, fields: { groups: [{ id, label, rule }], items: [{ id, groupId, text, why }] }, check: { "kind": "interaction", explanation } } }. ${String(minGroups)} or ${String(groups)} groups, whose rule repeats the label, and ${String(minCases)} to ${String(cases)} cases, each with why it goes there. explanation is the one line they read after.

There are no other questions: no quiz, no test, no summary.`;

const SCREENS = `## Write the screens

Each is { "kind": "explanation", attachment: { id, alt }, content: { text, frame?, ring? } }.

- text: one line, ${String(line)} characters at most, shorter is better. It says only what its picture shows, in the product's own words for what's there. **Bold** the one word people look for on the picture. Write it as you'd say it to a friend beside you.
- title: what the screen is called in the list of steps beside it on a computer, ${String(name)} characters at most, a verb first: "Turn on reminders". It isn't on the screen itself. A guess has none.
- alt: what the picture shows, for someone who can't see it.
- frame: the part of the picture to show: { x, y, width, height }, as shares of the whole picture from its top left corner. Keep only what the line is about, and cut out empty space, the product's own top bar and its main button at the bottom, unless the step is about them: on a phone that button sits right over the lesson's own, and people press the wrong one. What you leave out is cut off for good, so nobody can find it. Each picture gets its own: a list with two rows needs less than one with six. A clip has no frame: crop the file before you send it.
- ring: the same four numbers, around **the one thing to press**. Take the element's own box with 8 pixels of room on every side, so the ring goes around it and never over it, divided by the window's width and height, **after the screen has stopped moving, right before you save the picture**. Then draw the ring on your picture and look: one that sits beside the button sends people to the wrong place, and check_changes can't see it. The next picture has to be what that press opened. Never ring something nobody presses: bold is enough.
- text alone, without a picture, is set large. It's for a step nobody can take a picture of, and says the way there from the outside in, then what to do: "In **Billing**, turn on **Receipts by email**". A real picture is always better.
- video: { url }, when the company has a video of this on YouTube, Vimeo, Wistia, Loom or Mux. It plays over the picture, which is a moment of it. On the first screen url opens all of it. On another one it opens the part where someone does that step, as its host writes it: https://www.youtube-nocookie.com/embed/VIDEO?autoplay=1&start=24&end=32.
- The first screen shows the finished result.
- The last screen shows the product too.

${BUTTON}`;

const COVER = `## Pick its cover

cover is what stands beside its title on the page, too small for anything with words.

- When the first picture is a photo: "picture". The square keeps its middle, so that's where the thing it's about has to be.
- When it's a screenshot: a thin icon, by its name. Take the thing people do this with or get from it, such as receipt for sending an invoice, never a symbol of an idea, and never one another lesson of the page has, which get_page_lessons says.

The icons: ${COVER_ICONS.join(", ")}.`;

const CHECK = `## Before you propose

1. Send it to check_changes, and fix what it says.
2. Read it as someone who has never seen the product and holds a phone in one hand. On which screen would you close it? Take that one out.
3. Does each line match its picture, word for word? Is each ring on what its line says to press?
4. propose_changes, then give the person approveAt. To correct one that still waits, withdraw_changes first: its pictures are free again, with the same ids. They see every picture and line as visitors will, and nothing is on the page before an admin approves it.

To change one later, get_lesson shows its screens and ids. Lesson.setScreens with {id} for each screen that stays, and AcademyCourse.set changes its title or its cover.

The same lesson in another language is a Course.create with originalId, the placeId get_page_lessons gives, and the same kind. Take its pictures again with the product in that language when it has it. It stands in the same place under the same cover, and each visitor sees theirs.`;

const example = (lesson: object) => `## A whole lesson

Of an invented product. Your own facts and pictures go in it, never these.

{ "model": "Course", "create": ${JSON.stringify(lesson)} }`;

const HOW_TO_GUIDE = `# Make a how-to lesson

For someone who has the product and wants one thing done. They play it on a phone, one picture at a time, in about a minute. Its title is what they'll have done, as they'd say it, up to ${String(title)} characters: "Send an invoice".

**Leave out what the product's own buttons already say, and keep the steps nobody would guess:** where something is, what to choose, what to do when stuck, what comes out. People close a lesson that spends a screen on "press Continue". Four to six screens; ${String(minScreens)} to ${String(MAX_COMPANY_SCREENS)} are allowed. Every one shows the product. When the product is code, read guide: code instead.

${CAPTURE}

${SCREENS}

${DECIDE}

${COVER}

${CHECK}

${example(HOW_TO_EXAMPLE)}`;

const WHY_GUIDE = `# Make a why lesson

For someone who doesn't have the product yet. It sells by being useful even to people who never buy: a problem they know, why it's hard, what's different with this product, and what life is like with it. They play it on a phone in about two minutes. Its title is the problem in their own words, up to ${String(title)} characters: "You read it. A week later, it's gone".

About eight screens; ${String(minScreens)} to ${String(MAX_COMPANY_SCREENS)} are allowed. Besides real pictures, it can have:

1. **A guess to open with.** Ask about the problem, never about the product, with an answer that surprises people who live with it.
2. **Bars:** an explanation with text and visual, exactly as in the example: one fact, two to six bars, and source, which says who counted and when. Only a number the company or a source you opened really published.
3. **A comparison:** an explanation with text and compare: { others: [{ name, goodFor, stopsAt }], ours }. One to three other ways people do it today, never a rival's name. Say what each is truly good for and where it stops, yours included: an honest limit is why people believe the rest.

The other screens show the product doing what those three promise, in a real moment of someone's day. No list of features, no "powerful", no "easy": show it being easy.

${CAPTURE}

${SCREENS}

${DECIDE}

${COVER}

${CHECK}

${example(WHY_EXAMPLE)}`;

const CODE_GUIDE = `# Make a lesson of code

For someone who uses the product by writing code. It's a how-to: its title is what they'll have done, up to ${String(title)} characters. With only this lesson open they can do all of it, so every command and every file they need is on a screen. ${String(minScreens)} to ${String(MAX_COMPANY_SCREENS)} screens.

**Copy the code from your own docs or repository, line for line.** Never write, shorten or improve it. Run it first: what it prints is what you show.

## Write the screens

Each is { "kind": "explanation", content: { text } }. text is Markdown, with these in this order and nothing else:

1. One line on what to notice, up to ${String(line)} characters. **Bold** the word that matters.
2. The code, one block after another. A file: a fence with its language, title="src/send.ts" and the lines this screen is about, {5-8}. Send the whole file every time: people see your part with the rest folded, and what they copy runs. Of one over ${String(codeLines)} lines, send only your part, with … on a line of its own where you left something out. A command: a bash fence, as someone types it, without the $, and what it prints in a text fence right under it. Words to paste, such as a prompt: a fence with no language. What goes in one field of a form: a text fence with the field's name as its title. Something to look up or compare: a table of up to ${String(tableColumns)} columns and ${String(tableRows)} rows.
3. Where it can go wrong, a table: | You see | Do this |, up to ${String(fixes)} rows.
4. One line on why it's so, up to ${String(why)} characters, only when nobody would guess.

- The first screen is what they'll have: what it prints, with no command, since nobody can run it yet.
- A file comes before the command that runs it, and the last screen shows it working.
- If running it costs money, the screen that runs it says so.
- What's done in a browser is a real picture: attachment: { id, alt }, and one line. guide: howTo says how to take one.

${BUTTON}

${DECIDE}

${COVER}

${CHECK}

${example(CODE_EXAMPLE)}`;

export const PAGE_LESSON_GUIDES = {
  code: CODE_GUIDE,
  howTo: HOW_TO_GUIDE,
  why: WHY_GUIDE,
} as const satisfies Record<AcademyCourseKind | "code", string>;
