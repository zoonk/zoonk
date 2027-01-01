/** Every example here goes through the same checks as what an AI sends, in a test. */
const LESSON_EXAMPLE = {
  canDo: "Set the saddle at the right height for your legs.",
  description: "Find the height that keeps your knees from hurting.",
  ideas: [
    { label: "Low saddle", text: "A saddle that's too low keeps your knees bent, and they hurt." },
    { label: "Heel test", text: "With your heel on the low pedal, your leg should be straight." },
  ],
  screens: [
    {
      content: {
        text: "Nora rides 20 minutes to work. By Friday the front of her knees hurts, and nothing on the bike is broken. What's wrong?",
        variant: "text",
      },
      kind: "hook",
    },
    {
      content: {
        text: "Nora's saddle is too low. Her knees stay bent all the way around, so they push hard on every turn. That's why the front of them hurts.",
        title: "A low saddle hurts",
      },
      idea: 0,
      kind: "explanation",
    },
    {
      content: {
        problem: "How high should Nora's saddle be?",
        result: "Her leg is straight now, so with the front of her foot it bends just a little.",
        steps: [
          { text: "She sits on the bike, by a wall, and turns one pedal to its lowest point." },
          { text: "She puts her heel on that pedal. Her knee is still bent." },
          { text: "She raises the saddle until that leg is straight." },
        ],
        title: "The heel test",
      },
      idea: 1,
      kind: "workedExample",
    },
    {
      content: {
        basis: { position: 2, quote: "She raises the saddle until that leg is straight." },
        context: "Omar's heel is on the low pedal, and his knee is clearly bent.",
        options: [
          {
            isCorrect: true,
            reason: "A bent knee with the heel down means the saddle is too low for his legs.",
            text: "Raise the saddle",
          },
          {
            isCorrect: false,
            reason: "That bends his knee even more, and it would hurt sooner.",
            text: "Lower the saddle",
          },
          {
            isCorrect: false,
            reason:
              "That's how it should be with the front of the foot. With the heel, the leg is straight.",
            text: "Leave it: a bent knee is fine",
          },
        ],
        question: "What should Omar do?",
      },
      idea: 1,
      kind: "check",
    },
    { kind: "summary" },
  ],
  title: "Saddle height",
};

const ACTIVITY_EXAMPLES = {
  categorize: {
    check: {
      explanation: "What decides it is whether the bike can still stop.",
      kind: "interaction",
    },
    fields: {
      groups: [
        { id: "ride", label: "Ride it home", rule: "The bike still stops and steers." },
        { id: "walk", label: "Walk it", rule: "It might not stop or steer." },
      ],
      items: [
        { groupId: "ride", id: "bell", text: "The bell fell off", why: "It still stops." },
        { groupId: "walk", id: "cable", text: "A brake cable snapped", why: "It can't stop well." },
        { groupId: "ride", id: "squeak", text: "The chain squeaks", why: "It only needs oil." },
      ],
    },
    prompt: "Ride it or walk it?",
    template: "categorize",
  },
  findError: {
    check: { explanation: "Everything after a wrong step goes wrong too.", kind: "interaction" },
    fields: {
      correction: "Put the heel on the pedal, not the toes.",
      errorStepId: "toes",
      problem: "Leo sets his saddle and his knees still hurt.",
      steps: [
        { id: "low", text: "He turns a pedal to its lowest point." },
        { id: "toes", text: "He puts his toes on it." },
        { id: "raise", text: "He raises the saddle until that leg is straight." },
      ],
      why: "With the toes down, a straight leg means the saddle is too high.",
    },
    prompt: "Find Leo's mistake",
    template: "findError",
  },
  matchPairs: {
    check: { explanation: "Each sign points to one part.", kind: "interaction" },
    fields: {
      pairs: [
        { id: "a", left: "Knees hurt in front", right: "Saddle too low" },
        { id: "b", left: "Hips rock from side to side", right: "Saddle too high" },
        { id: "c", left: "Hands go numb", right: "Handlebar too low" },
      ],
    },
    prompt: "Match sign and cause",
    template: "matchPairs",
  },
  processOrder: {
    check: { explanation: "You can only test a height once it's set.", kind: "interaction" },
    fields: {
      steps: [
        { id: "loosen", text: "Loosen the bolt under the saddle" },
        { id: "slide", text: "Slide the saddle up", why: "It moves only once it's loose." },
        { id: "tighten", text: "Tighten the bolt", why: "It has to hold you before you sit." },
        {
          id: "test",
          text: "Sit and try the heel test",
          why: "Now it's safe to put weight on it.",
        },
      ],
    },
    prompt: "Put the steps in order",
    template: "processOrder",
  },
};

const LESSON_ACTIVITIES = Object.values(ACTIVITY_EXAMPLES);

/** How a company's AI writes a lesson: all it needs to do it well at the first or second try. */
export const LESSON_GUIDE = `# Write a lesson for a team

For a course only the company's team opens (audience: "team"). A lesson on the company's page is another thing: ask for guide: howTo or why.

Send screens with a lesson in Course.create, Chapter.create or Lesson.create, or with setScreens for a lesson that's there but not written (version 0). It's ready the moment a person approves it, and writing it costs the company nothing. A lesson without screens is written by Zoonk's AI when the first person opens it, on the company's bill.

A lesson teaches one idea in about 3 minutes, on 6 to 10 phone screens.

## Screens

Each is { kind, content }. idea is the place in ideas, from 0, of the idea it teaches or asks about.

- hook: { variant: "text", text }. First screen. A person in a real moment, ending on the question the lesson answers. No greeting, no "in this lesson".
- hook as a guess, after the first explanation or not at all: { variant: "guess", question, options: [{ text, isCorrect }], reveal }. It never counts.
- explanation: { title, text }. One idea through one example: what happens, then why, then its name in **bold**.
- workedExample: { title, problem, steps: [{ text }], result }. 2 to 8 steps, shown one tap at a time.
- check: { context?, question, options: [{ text, isCorrect, reason }], basis? }. 2 to 5 options, exactly one correct, a reason on every one: people read it after answering. basis is { position, quote }: the earlier screen, from 0, and its sentence that decides the answer, copied exactly.
- activity: { template, prompt, fields, check }. Something to do with the hands. One example of each is below.
- summary: last screen. Send { "kind": "summary" } and it shows the ideas.

ideas: 2 to 4 of { label, text }, each idea in one sentence. People see the labels before they start.

A picture goes on a hook, an explanation or a check, beside content. A real one, of the tool or the place they work with: attachment: { id, alt }, with the id attach_picture answers. One our AI draws: picture: { prompt, alt }, made only after an admin asks for it, for a small price. Use one only when seeing it teaches something words can't.

A check joins the questions people are asked again later, so write it to be understood alone. When it needs an earlier screen, add standsAlone: false beside content.

Also beside content, when it helps: highlight: { example, underline } frames a whole sentence of an explanation and underlines words of it, copied exactly. citation: { sourceId, page } shows where it comes from, with an id from namedPages in list_sources.

Once the lesson is there, get_lesson shows all of it, and everything in it can change: more practice questions (Item.create), and what the buddy answers when someone taps a suggestion (TutorSharedAnswer.create), which then uses no AI.

## What makes it good

- Ask every 2 or 3 screens, with at least 2 checks in a lesson: review asks them again later, and nothing else. Never ask what a screen just said: change the case, so the idea decides the answer.
- Wrong options are mistakes people really make, as long and as specific as the right one.
- A reason says why, and names an option by its words: the app shuffles them.
- Under 250 characters a screen and 60 an option. Refused over 1,200.
- Write as you'd say it to a friend: short sentences, everyday words, "you", a real case before any rule.
- Use only facts from the company's own material. If a number or a rule isn't there, leave it out.
- Text takes **bold**, _italics_, lists, tables and code. No headings, links or images.
- Every lesson of a course teaches something different, in the order people need it.

If a long course doesn't fit in one message, send its first chapters with Course.create and the others with Chapter.create once it's approved.

## A whole lesson

${JSON.stringify(LESSON_EXAMPLE)}

## Activities

${LESSON_ACTIVITIES.map((content) => JSON.stringify(content)).join("\n")}`;
