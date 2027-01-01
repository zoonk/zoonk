export const HOW_TO_EXAMPLE = {
  cover: "receipt",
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
            title: "The invoice they get",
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
            title: "Copy their last one",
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
            title: "Say what you did",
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
            title: "Turn on reminders",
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
            title: "See that it's sent",
          },
          kind: "explanation",
        },
      ],
    },
  ],
  title: "Send an invoice",
};

export const WHY_EXAMPLE = {
  cover: "banknote",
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
            title: "Waiting costs weeks",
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
            title: "Send it before you leave",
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
            title: "They press Pay",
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
            title: "Three ways to ask",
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
            title: "Every one is paid",
          },
          kind: "explanation",
        },
      ],
    },
  ],
  title: "You did the work. The money comes weeks later",
};

const SEND_FILE = `\`\`\`ts title="src/send-invoice.ts" {5-8}
import { Papertrail } from "papertrail";

const papertrail = new Papertrail(process.env.PAPERTRAIL_KEY);

const invoice = await papertrail.invoices.create({
  to: "rosa@garden.example",
  lines: [{ what: "Garden, two days", price: 240 }],
});

console.log(\`Sent \${invoice.number} to Rosa\`);
\`\`\``;

const SENT = "```text\nSent INV-0042 to Rosa\n```";

export const CODE_EXAMPLE = {
  cover: "laptop",
  kind: "howTo",
  language: "en",
  lessons: [
    {
      screens: [
        {
          content: {
            text: `In five minutes your own code does this.\n\n${SENT}`,
            title: "What your code sends",
          },
          kind: "explanation",
        },
        {
          content: {
            action: { label: "Open your keys", url: "https://papertrail.example/keys" },
            text: "Install it, and put your key where the code reads it.\n\n```bash\nnpm install papertrail\nexport PAPERTRAIL_KEY=pt_live_…\n```",
            title: "Install it, add your key",
          },
          kind: "explanation",
        },
        {
          content: {
            text: `Say who pays and what for. The price is all it needs.\n\n${SEND_FILE}\n\nPapertrail numbers it and adds the day it's due.`,
            title: "Create send-invoice.ts",
          },
          kind: "explanation",
        },
        {
          content: {
            options: [
              { isCorrect: false, text: "A second invoice" },
              { isCorrect: true, text: "Nothing new, the same invoice" },
              { isCorrect: false, text: "An error" },
            ],
            question: "You run it twice by mistake. What does Rosa get?",
            reveal: "The same lines on the same day are one invoice.",
            variant: "guess",
          },
          kind: "hook",
        },
        {
          content: {
            text: `Run it, as often as you like. The number stays the same.\n\n\`\`\`bash\nnpx tsx src/send-invoice.ts\n\`\`\`\n${SENT}\n\n| You see | Do this |\n| --- | --- |\n| \`Wrong key\` | Copy it again, whole. It starts with \`pt_live_\` |`,
            title: "Run it",
          },
          kind: "explanation",
        },
      ],
    },
  ],
  title: "Send an invoice from your code",
};
