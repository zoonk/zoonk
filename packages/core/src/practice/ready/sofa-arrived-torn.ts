import { type ReadySituation } from "./ready-situation";

export const sofaArrivedTorn: ReadySituation = {
  channels: ["phone", "chat"],
  id: "sofa-arrived-torn",
  language: "en",
  openingTells: true,
  page: {
    goals: ["Find out what she needs", "Say only what’s true", "Agree on a day"],
    needsAsking: true,
    offer:
      "A new one takes ten days. The shop has the same one on display, and a driver free on Friday until eight in the evening. She pays nothing either way.",
    opening: "Hi, it’s Diane Foster. Your driver just left me a sofa with a ripped corner.",
    person: {
      about: "in a hurry, not rude",
      age: 58,
      face: "sofa-arrived-torn",
      gender: "woman",
      name: "Diane Foster",
      relation: "a customer",
    },
    secrets: [
      {
        cues: [
          { moment: "You start", reply: "Annoyed. It’s your second call today" },
          { moment: "They ask when you need it", reply: "Saturday. Your mother turns eighty" },
          { moment: "They only say sorry", reply: "“That doesn’t help me”" },
          {
            moment: "They offer the one on display",
            reply: "Ask if people sat on it, then say yes",
          },
          { moment: "They only have a day next week", reply: "Hang up" },
        ],
        hides:
          "She needs it by Saturday: her mother turns eighty and eleven people are coming. She has already picked another sofa at another shop.",
        limit:
          "A sofa in her house by Friday night. The one on display is fine once she hears that somebody will check it. After Friday she wants her money back.",
      },
      {
        cues: [
          { moment: "You start", reply: "Tired. You waited at home all day" },
          {
            moment: "They ask what day works",
            reply: "You can’t miss work again. You’re home after six",
          },
          { moment: "They give a day with no hour", reply: "“And I wait all day again?”" },
          {
            moment: "They offer Friday after six",
            reply: "Ask them to repeat the hour, then say yes",
          },
          { moment: "They say the driver decides", reply: "Hang up" },
        ],
        hides:
          "She lost a day’s pay to wait for this sofa, and she can’t lose another. Nobody is home before six.",
        limit:
          "Either sofa, with a day and an hour after six in the evening promised now. A day with no hour is no use to her.",
      },
      {
        cues: [
          { moment: "You start", reply: "Suspicious. Ask if this call is recorded" },
          {
            moment: "They ask what worries you",
            reply: "Another shop charged you twice for a return",
          },
          { moment: "They talk about days only", reply: "“And who pays for that?”" },
          { moment: "They say it all costs you nothing", reply: "Take the first day they have" },
          { moment: "They say they’re not sure", reply: "Ask for your money back and hang up" },
        ],
        hides:
          "The last shop she returned something to charged her for the pickup and kept the money for two months. She’s sure it’s about to happen again.",
        limit:
          "Either sofa, on any day, once she’s told plainly that the pickup and the new delivery cost her nothing.",
      },
    ],
    starts: "annoyed",
    story: "Her sofa came this morning with a ripped corner.",
    title: "The sofa arrived torn",
    wants: "A sofa with nothing wrong with it, soon.",
    worse: [
      "“Unfortunately”",
      "A second sorry with nothing after it",
      "Being asked for the order number again",
    ],
  },
  picture: "sofa",
  team: "support",
};
