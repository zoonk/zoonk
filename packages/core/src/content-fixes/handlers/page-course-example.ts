/**
 * Whole lessons for an AI to learn from, of an invented product. A test sends each one as it is,
 * with pictures of its own.
 */
export const HOW_TO_EXAMPLE = {
  kind: "howTo",
  language: "en",
  lessons: [
    {
      screens: [
        {
          attachment: {
            alt: "An invoice open on a phone: Rosa's garden, $240, with a green Pay button",
            id: "0193cfe6-604d-7fb2-ad00-000000000001",
          },
          content: {
            frame: { height: 0.62, width: 1, x: 0, y: 0.1 },
            text: "In two minutes your customer has this: what they owe, and a **Pay** button.",
          },
          kind: "explanation",
        },
        {
          attachment: {
            alt: "The Invoices list with a menu open over Rosa's last one: Copy, Print, Delete",
            id: "0193cfe6-604d-7fb2-ad00-000000000002",
          },
          content: {
            ring: { height: 0.08, width: 0.6, x: 0.35, y: 0.31 },
            text: "Worked for them before? Hold their last invoice and press **Copy**. It's half done.",
          },
          kind: "explanation",
        },
        {
          attachment: {
            alt: "Rosa's new invoice with one line: Garden, two days, $240",
            id: "0193cfe6-604d-7fb2-ad00-000000000003",
          },
          content: {
            frame: { height: 0.5, width: 1, x: 0, y: 0 },
            text: "Say what you did in **their words**: “Garden, two days”, not “Services”.",
          },
          kind: "explanation",
        },
        {
          attachment: {
            alt: "The end of the invoice, with a switch: Remind them after 7 days",
            id: "0193cfe6-604d-7fb2-ad00-000000000004",
          },
          content: {
            frame: { height: 0.45, width: 1, x: 0, y: 0.55 },
            ring: { height: 0.08, width: 0.92, x: 0.04, y: 0.72 },
            text: "Hate asking for money? Turn on **Remind them** and it writes for you.",
          },
          kind: "explanation",
        },
        {
          attachment: {
            alt: "The Invoices list again, with Rosa's new one marked Sent",
            id: "0193cfe6-604d-7fb2-ad00-000000000005",
          },
          content: {
            action: { label: "Send an invoice", url: "https://papertrail.example/invoices/new" },
            frame: { height: 0.45, width: 1, x: 0, y: 0 },
            text: "It says **Sent** now, and **Paid** the moment she pays.",
          },
          kind: "explanation",
        },
      ],
    },
  ],
  title: "Send an invoice",
};

export const WHY_EXAMPLE = {
  kind: "why",
  language: "en",
  lessons: [
    {
      screens: [
        {
          content: {
            options: [
              { isCorrect: false, text: "About the same" },
              { isCorrect: false, text: "Twice as long" },
              { isCorrect: true, text: "Three times as long" },
            ],
            question:
              "You send an invoice a month after the job. How much longer do they take to pay?",
            reveal: "31 days, against 9 when it's sent the same day. The work isn't fresh anymore.",
            variant: "guess",
          },
          kind: "hook",
        },
        {
          content: {
            text: "Every day you wait to send it, they feel less in a hurry to pay it.",
            visual: {
              axisStart: 0,
              categories: ["Sent the same day", "Sent a month later"],
              categoryLabel: "When it's sent",
              chart: "bar",
              kind: "chart",
              // oxlint-disable-next-line eslint/no-magic-numbers -- The two bars it draws.
              series: [{ name: "Days until it's paid", values: [9, 31] }],
              source: "Papertrail, 12,000 invoices, 2025",
              title: "Days until an invoice is paid",
              unit: "days",
              valueLabel: "Days",
            },
          },
          kind: "explanation",
        },
        {
          attachment: {
            alt: "A new invoice on a phone, with Rosa's name and the price filled in",
            id: "0193cfe6-604d-7fb2-ad00-000000000001",
          },
          content: {
            text: "Papertrail knows your customers and prices, so you send it **before you leave**.",
          },
          kind: "explanation",
        },
        {
          attachment: {
            alt: "The same invoice on Rosa's phone, with a green Pay button",
            id: "0193cfe6-604d-7fb2-ad00-000000000002",
          },
          content: {
            frame: { height: 0.62, width: 1, x: 0, y: 0.1 },
            text: "Rosa opens it on her phone and presses **Pay**. No bank details to type.",
          },
          kind: "explanation",
        },
        {
          content: {
            compare: {
              others: [
                {
                  goodFor: "Works anywhere, no battery",
                  name: "A paper invoice",
                  stopsAt: "Nobody reminds them",
                },
                {
                  goodFor: "Free, and you know it already",
                  name: "A spreadsheet",
                  stopsAt: "You type it all again each time",
                },
              ],
              ours: {
                goodFor: "Sends it, reminds them, takes the payment",
                name: "Papertrail",
                stopsAt: "Your customer needs an email",
              },
            },
            text: "Three ways to ask for your money",
          },
          kind: "explanation",
        },
        {
          attachment: {
            alt: "The Invoices list, with Rosa's and every other one marked Paid",
            id: "0193cfe6-604d-7fb2-ad00-000000000003",
          },
          content: {
            action: { label: "Send your first one", url: "https://papertrail.example/start" },
            text: "Then the month looks like this: every line says **Paid**.",
          },
          kind: "explanation",
        },
      ],
    },
  ],
  title: "You did the work. The money comes weeks later",
};
