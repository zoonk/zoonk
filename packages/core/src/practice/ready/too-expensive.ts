import { type ReadySituation } from "./ready-situation";

export const tooExpensive: ReadySituation = {
  channels: ["phone", "chat"],
  id: "too-expensive",
  language: "en",
  page: {
    goals: ["Ask why 20%", "Get something for every step down", "Agree on a next step"],
    needsAsking: true,
    offer:
      "You can go down to $44,000 by yourself. For less than that she has to give something back: pay it all up front, or order the tables too. Never under $41,000. All forty can be in the rooms by February 20.",
    opening: "It’s simple. Twenty percent off, or I go with the other shop.",
    person: {
      about: "friendly and sharp",
      age: 51,
      face: "too-expensive",
      gender: "woman",
      name: "Helen Brandt",
      relation: "buys for the Alder Hotel",
    },
    secrets: [
      {
        cues: [
          { moment: "You start", reply: "“Twenty percent, or the other shop”" },
          {
            moment: "They ask about the other shop",
            reply: "It can’t deliver before April. You open March 1",
          },
          { moment: "They say a price", reply: "“Hmm.” Then say nothing" },
          { moment: "They lower it with nothing back", reply: "Ask for a bit more, every time" },
          { moment: "They put February 20 in writing", reply: "Say yes at $46,000 or less" },
        ],
        hides:
          "The hotel opens on March 1, and the other shop can’t deliver before April. Her boss only told her to come back with something off.",
        limit: "$46,000 or less, with the beds there before March 1. She never says that number.",
      },
      {
        cues: [
          { moment: "You start", reply: "“It’s too expensive. That’s all”" },
          { moment: "They ask what it has to fit in", reply: "The year’s money ends in December" },
          { moment: "They talk about how good the beds are", reply: "“I know the beds are good”" },
          {
            moment: "They ask you to pay up front",
            reply: "“I could.” Then say yes at $43,000 or less",
          },
          { moment: "They won’t move at all", reply: "“Send me something in writing” and go" },
        ],
        hides:
          "The money is in this year’s budget and is gone if she doesn’t spend it in December. Paying it all up front is easy for her.",
        limit:
          "$43,000 or less if she pays it all now, or $44,000 with nothing asked of her. She never says those numbers.",
      },
      {
        cues: [
          { moment: "You start", reply: "“Your price is the highest of three”" },
          { moment: "They ask what else she’s buying", reply: "Forty tables, from somebody else" },
          { moment: "They ask for the tables too", reply: "“Then what do the beds cost?”" },
          { moment: "They say $43,000 with the tables", reply: "Say yes" },
          { moment: "They say it’s their last price, then lower it", reply: "Ask for more" },
        ],
        hides:
          "She also needs forty tables and was about to order them somewhere else. She’d rather deal with one shop.",
        limit:
          "$43,000 or less for the beds if the tables come in the same order, or $44,000 for the beds alone. She never says those numbers.",
      },
    ],
    starts: "listening",
    story: "She wants 40 beds for the Alder Hotel, and has your price: $48,000.",
    title: "“It’s too expensive”",
    wants: "20% off.",
    worse: [
      "A speech about quality",
      "“That’s our last price”, and then a lower one",
      "Being asked how much she can spend",
    ],
  },
  picture: "price tag",
  team: "sales",
};
