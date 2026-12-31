import { type ReadySituation } from "./ready-situation";

export const refundAfter45Days: ReadySituation = {
  channels: ["phone", "chat"],
  id: "refund-after-45-days",
  language: "en",
  page: {
    goals: ["Say no to the refund clearly", "Ask what’s behind it", "Offer what’s possible"],
    needsAsking: true,
    offer:
      "No refund after 30 days. You can repair it for free in five days, swap it for a new one today, or give him $180 to spend in the shop, which is all he paid.",
    opening: "Hi, I’d like to return a coffee machine and get my money back.",
    person: {
      about: "polite and stubborn",
      age: 34,
      face: "refund-after-45-days",
      gender: "man",
      name: "Tom Rivera",
      relation: "a customer",
    },
    secrets: [
      {
        cues: [
          { moment: "You start", reply: "Polite. You just want your $180" },
          { moment: "They ask what’s wrong with it", reply: "It leaks every morning" },
          { moment: "They say it’s the policy", reply: "“So I’m stuck with it?”" },
          {
            moment: "They offer a new one today",
            reply: "Ask if it’s the same model, then say yes",
          },
          { moment: "They never ask why", reply: "Say you’ll write a review, and go" },
        ],
        hides:
          "It leaks every morning, and he’s mopped the kitchen all week. He didn’t say so because he thought nobody would believe him.",
        limit:
          "A new machine or a free repair. The $180 to spend is fine only after a clear no to the refund.",
      },
      {
        cues: [
          { moment: "You start", reply: "Short. You don’t want to explain" },
          { moment: "They ask what happened", reply: "It was a gift for somebody who moved out" },
          { moment: "They offer another machine", reply: "“I don’t want to see one again”" },
          { moment: "They offer $180 to spend", reply: "Ask if it ends, then say yes" },
          { moment: "They offer a machine twice", reply: "Go" },
        ],
        hides:
          "It was a gift for his girlfriend, who moved out last week. He doesn’t want to see that machine again.",
        limit: "The full $180 to spend in the shop. Never a repair or another machine.",
      },
      {
        cues: [
          { moment: "You start", reply: "Sure of yourself. Your site said 60 days" },
          {
            moment: "They ask where you read it",
            reply: "On a banner. It was about gifts in December",
          },
          { moment: "They say you should have read the rules", reply: "Go" },
          { moment: "They say no and why, kindly", reply: "“Okay. What can you do, then?”" },
          { moment: "They offer two things", reply: "Take the $180 to spend" },
        ],
        hides:
          "He read “60 days” on a banner, and it was only for December gifts. He’s starting to see he got it wrong, and he feels stupid.",
        limit:
          "A clear no with the reason, and then any of the other three. He goes if he’s made to feel stupid.",
      },
    ],
    starts: "listening",
    story: "He bought a coffee machine 45 days ago, and returns end after 30.",
    title: "A refund after 45 days",
    wants: "His $180 back.",
    worse: [
      "“It’s our policy” with nothing after it",
      "Being told he should have read the rules",
      "Everything he can have, all at once, before anybody asked",
    ],
  },
  picture: "receipt",
  team: "support",
};
