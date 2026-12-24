/* oxlint-disable no-magic-numbers -- Fixture content is literal lesson data. */

export const busTickets = {
  check: {
    explanation: "One line asks, one line multiplies, and the last one tells the person.",
    kind: "interaction",
  },
  fields: {
    example: { code: "ticket = 3\nprint(ticket)" },
    fileName: "tickets.py",
    free: "Now raise the price of a ticket and run it again.",
    input: ["5"],
    language: "python",
    steps: [
      {
        answer: ["*"],
        ask: "Pick the sign that gets there.",
        code: "ticket = 3\nprint(ticket ____ 4)",
        others: [
          { line: "That adds the 4 to the price of one ticket.", text: "+" },
          { line: "That splits one ticket among 4 people.", text: "/" },
        ],
        tell: "A family wants 4 tickets. The screen should show what they pay.",
        why: "`*` multiplies: 4 tickets at 3 each.",
      },
      {
        answer: ["input"],
        ask: "Make it wait for an answer.",
        code: 'ticket = 3\ncount = int(____("How many tickets? "))\nprint(ticket * count)',
        others: [
          {
            line: "It shows the question and goes on without waiting for a number.",
            text: "print",
          },
        ],
        tell: "The next family wants another number. The machine should ask how many.",
        why: "`input` shows the question and waits for what the person types.",
      },
      {
        answer: ['"You pay"', ", ", "ticket * count"],
        ask: "Build what goes on the screen.",
        code: 'ticket = 3\ncount = int(input("How many tickets? "))\nprint(____)',
        others: [
          { line: "In quotes, it writes these words and no number.", text: '"ticket * count"' },
        ],
        tell: "The number alone says little. It should say what it is.",
        why: "Quotes hold the words to show, and the comma adds the number.",
      },
    ],
  },
  opening:
    "This program runs inside a bus ticket machine. For now it only shows the price of one ticket.",
  prompt: "Make the ticket machine work",
  template: "codeRunner",
};

export const borrowedBooks = {
  check: {
    explanation: "`WHERE` keeps the rows that fit, and `ORDER BY` puts them in line.",
    kind: "interaction",
  },
  data: { isExample: true },
  fields: {
    example: { code: "SELECT title\nFROM books;" },
    free: "Now show the books with fewer pages first.",
    steps: [
      {
        answer: ["<"],
        ask: "Keep only the short ones.",
        code: "SELECT title\nFROM books\nWHERE pages ____ 200;",
        others: [{ line: "That keeps the long ones.", text: ">" }],
        tell: "Omar has one free evening. He wants a book with fewer than 200 pages.",
        why: "`<` means less than, so every book left has fewer than 200 pages.",
      },
      {
        answer: ["title, pages"],
        ask: "Show the pages too.",
        code: "SELECT ____\nFROM books\nWHERE pages < 200;",
        others: [{ line: "That shows the pages without saying of which book.", text: "pages" }],
        tell: "Two books are left. Omar can't see how long each one is.",
        why: "`SELECT` names every column to show, with a comma between them.",
      },
    ],
    tables: [
      {
        columns: [
          { name: "title", type: "text" },
          { name: "pages", type: "integer" },
        ],
        name: "books",
        rows: [
          ["The Lighthouse", 180],
          ["Red Desert", 420],
          ["Two Bikes", 96],
        ],
      },
    ],
  },
  opening: "A small library keeps its books in a table. This question asks it for every title.",
  prompt: "Find a book for tonight",
  template: "sqlPlayground",
};

export const lockerCodes = {
  check: {
    explanation: "One letter, then two digits, and nothing before or after.",
    kind: "interaction",
  },
  fields: {
    example: { code: String.raw`\d` },
    free: "Now try to accept codes with three digits.",
    mode: "regex",
    shouldMatch: ["B07", "K42"],
    shouldNotMatch: ["07B", "BB7", "B071"],
    steps: [
      {
        answer: ["[A-Z]"],
        ask: "Ask for a letter first.",
        code: String.raw`^____\d\d`,
        others: [
          { line: "That asks for a third digit, so no locker opens.", text: String.raw`\d` },
        ],
        tell: "A locker's code starts with a capital letter. Then come two digits.",
        why: "`[A-Z]` stands for any one capital letter.",
      },
      {
        answer: ["$"],
        ask: "End the code there.",
        code: String.raw`^[A-Z]\d\d____`,
        others: [{ line: "That lets anything come after.", text: ".*" }],
        tell: "One long code still gets in, because nothing says where the code ends.",
        why: "`$` marks the end, so nothing can follow the two digits.",
      },
    ],
    task: "Accept only the codes of real lockers.",
  },
  opening: "A gym door reads locker codes. This pattern only checks for a digit somewhere.",
  prompt: "Let only real codes in",
  template: "patternTester",
};

export const taxiFare = {
  check: { explanation: "Start with the fixed fee, then add 2 for each km.", kind: "interaction" },
  data: { isExample: true },
  fields: {
    example: { code: "2 * km" },
    examples: [
      { inputs: [{ name: "km", value: 1 }], output: 6 },
      { inputs: [{ name: "km", value: 5 }], output: 14 },
      { inputs: [{ name: "km", value: 10 }], output: 24 },
    ],
    free: "Now try a taxi that charges 3 per km.",
    mode: "formula",
    steps: [
      {
        answer: ["+ 4"],
        ask: "Add the fixed fee.",
        code: "2 * km ____",
        others: [{ line: "That multiplies the fee for every km.", text: "* 4" }],
        tell: "Every ride also costs 4 to start, however short it is.",
        why: "The fee is paid once, so it's added once.",
      },
      {
        answer: ["km"],
        ask: "What changes from ride to ride?",
        code: "2 * ____ + 4",
        others: [{ line: "Then every ride would cost the same.", text: "5" }],
        tell: "The same rule has to work for a ride of any length.",
        why: "`km` takes the length of each ride.",
      },
    ],
    task: "Give the price of each ride.",
    tolerance: { kind: "absolute", value: 0 },
  },
  opening: "A taxi charges 2 for each km. This formula gives that part of the price.",
  prompt: "Write the taxi's price rule",
  template: "patternTester",
};
