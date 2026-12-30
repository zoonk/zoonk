/** An id of its own, so a tool someone connected goes on working after the demo is written again. */
export const DEMO_COMPANY_ID = "01a2f000-0000-7000-8000-0000000000d0";

export const DEMO_COMPANY = {
  description: "A made-up bike shop with made-up customers, for trying Zoonk for Brands.",
  name: "Zoonk Demo",
  slug: "zoonk-demo",
};

export const DEMO_LANGUAGE = "en";

export const DEMO_PAGE = {
  example: "stop my chain from slipping",
  line: "A made-up bike shop, for trying Zoonk for Brands.",
};

export const DEMO_PRODUCT = {
  about: "Pedals, chains, cables and brake pads for city bikes.",
  description: "Spare parts for city bikes: pedals, chains, cables and brake pads.",
  line: "Parts to fix your bike at home.",
  name: "Bike parts",
  slug: "bike-parts",
};

/** Nobody can own a mailbox at example.com, so no one signs in as these people or gets their mail. */
function person(asked: { daysAgo: number; name: string; words: string }) {
  const mailbox = asked.name.toLowerCase().replaceAll(" ", ".");
  return { ...asked, email: `${mailbox}@zoonk-demo.example.com` };
}

/** The last one is what the course answers. */
export const DEMO_PROBLEMS = [
  {
    asked: [
      person({ daysAgo: 2, name: "Nora Lind", words: "My chain jumps when I push hard uphill" }),
      person({
        daysAgo: 6,
        name: "Omar Haddad",
        words: "The chain slips every time I stand on the pedals",
      }),
      person({ daysAgo: 13, name: "Ines Moreau", words: "My bike skips when I start at a light" }),
    ],
    summary: "The chain jumps over the teeth when they push hard.",
    title: "Stop a chain from slipping",
  },
  {
    asked: [
      person({ daysAgo: 4, name: "Leo Varga", words: "My front brake screams when it rains" }),
      person({
        daysAgo: 17,
        name: "Mia Tanaka",
        words: "The back brake squeals and I don't know why",
      }),
    ],
    summary: "The brakes squeal, most of all in the rain.",
    title: "Quiet a squealing brake",
  },
  {
    asked: [
      person({
        daysAgo: 9,
        name: "Sam Okoro",
        words: "I bought the wrong pedals. Can I still send them back?",
      }),
    ],
    summary: "They bought a part that doesn't fit and want to take it back.",
    title: "Return a part that doesn't fit",
  },
];

const RETURNS_LESSON = {
  canDo: "Return a part in time, with what the shop asks for.",
  description: "How long you have, and what to bring.",
  ideas: [
    { label: "30 days", text: "A part can come back for 30 days after you buy it." },
    { label: "The receipt", text: "Bring the receipt, on paper or on your phone." },
  ],
  screens: [
    {
      content: {
        text: "Nora bought pedals on May 2. They don't fit her bike, and now it's May 20. Can she still take them back?",
        variant: "text",
      },
      kind: "hook",
    },
    {
      content: {
        text: "Nora can still take them back. She bought the pedals 18 days ago. A part can come back for 30 days.",
        title: "You have 30 days",
      },
      idea: 0,
      kind: "explanation",
    },
    {
      content: {
        problem: "What does Nora bring to the shop?",
        result: "The shop takes the pedals back. The receipt said when she bought them.",
        steps: [
          { text: "She puts the pedals in a bag." },
          { text: "She finds the receipt in her email." },
          { text: "She shows it at the counter, on her phone." },
        ],
        title: "What to bring",
      },
      idea: 1,
      kind: "workedExample",
    },
    {
      content: {
        basis: { position: 1, quote: "A part can come back for 30 days." },
        context: "Omar bought a chain 40 days ago. It's still in its box, and he has the receipt.",
        options: [
          {
            isCorrect: true,
            reason: "He bought it 40 days ago, and a part can come back for 30.",
            text: "No, it's too late",
          },
          {
            isCorrect: false,
            reason: "The box doesn't give him more time. What counts is the day he bought it.",
            text: "Yes, it's still in its box",
          },
          {
            isCorrect: false,
            reason: "The receipt shows the day he bought it, and that was over 30 days ago.",
            text: "Yes, he has the receipt",
          },
        ],
        question: "Can he return it?",
      },
      idea: 0,
      kind: "check",
    },
    {
      content: {
        basis: { position: 2, quote: "She shows it at the counter, on her phone." },
        context: "Ines bought a brake cable last week. Her receipt came by email.",
        options: [
          {
            isCorrect: true,
            reason: "A receipt on the phone says when she bought it, like one on paper.",
            text: "Show the email at the counter",
          },
          {
            isCorrect: false,
            reason: "The shop needs to see when she bought it, so she has to show the receipt.",
            text: "Bring only the cable",
          },
          {
            isCorrect: false,
            reason: "She doesn't need paper, and waiting uses up her 30 days.",
            text: "Wait for a paper receipt",
          },
        ],
        question: "How does she return it?",
      },
      idea: 1,
      kind: "check",
    },
    { kind: "summary" },
  ],
  title: "Returning a part",
};

export const DEMO_COURSE = {
  chapters: [
    {
      description: "Take back a part that doesn't fit.",
      lessons: [RETURNS_LESSON],
      title: "Returns",
    },
  ],
  description: "Take back a part that doesn't fit, before it's too late.",
  language: DEMO_LANGUAGE,
  title: "Return a part that doesn't fit",
};
