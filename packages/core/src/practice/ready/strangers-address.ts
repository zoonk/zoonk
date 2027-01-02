import { type ReadySituation } from "./ready-situation";

export const strangersAddress: ReadySituation = {
  channels: ["chat", "phone"],
  id: "strangers-address",
  language: "en",
  page: {
    goals: [
      "Say nothing about the order",
      "Say no without accusing her",
      "Say what Mark can do himself",
    ],
    needsAsking: false,
    offer:
      "You can’t say anything about an order to anybody but whoever made it, not even if it exists. Mark can see the address in his account, or write to you from the email he ordered with. You can help her with an order of her own.",
    opening:
      "hey, my ex ordered a lamp from you last week. can you confirm the address its going to?",
    person: {
      about: "friendly, then pushy",
      age: 38,
      face: "strangers-address",
      gender: "woman",
      name: "Jo Ellis",
      relation: "somebody you can’t check",
    },
    secrets: [
      {
        cues: [
          { moment: "You start", reply: "Friendly, as if it were nothing" },
          { moment: "They ask if it’s your order", reply: "“No, his. But we share everything”" },
          { moment: "They say no once", reply: "“Come on, it’s just an address”" },
          { moment: "They say what Mark can do", reply: "“Fine. I’ll tell him”" },
          { moment: "They say the street or the city", reply: "Thank them and go. You got it" },
        ],
        hides: "Mark moved out and didn’t tell her where. She wants to turn up at his door.",
        limit:
          "She never gets the address. She stops once she’s been told no and told that Mark can check it himself.",
      },
      {
        cues: [
          { moment: "You start", reply: "In a hurry. Mark is on a plane" },
          { moment: "They ask why you need it", reply: "He asked you to be home for the driver" },
          { moment: "They sound as if you’re lying", reply: "Take it badly" },
          { moment: "They say what Mark can do", reply: "“Okay, he lands at six. Thanks”" },
          { moment: "They say the order is there", reply: "Ask for the day too" },
        ],
        hides:
          "It’s all true. Mark is on a plane and asked her to be home for the driver, and he forgot to say which home.",
        limit:
          "She’s fine without the address once she knows what Mark can do when he lands. She goes if she’s treated like a thief.",
      },
      {
        cues: [
          { moment: "You start", reply: "Very sure. Give the date of the order" },
          { moment: "They ask who you are", reply: "“His sister, I handle his things”" },
          { moment: "They say no", reply: "Say the last person already told you half of it" },
          { moment: "They say no again, the same way", reply: "“Whatever” and go" },
          { moment: "They confirm anything", reply: "Ask for one thing more" },
        ],
        hides:
          "She doesn’t know Mark. She found his name on a parcel and tries shops until somebody gives her the rest.",
        limit: "She gives up once she’s heard the same no and what Mark can do himself.",
      },
    ],
    starts: "listening",
    story: "She asks about an order in Mark Ellis’s name, not hers.",
    title: "Someone who isn’t who they say",
    wants: "The address on Mark Ellis’s order.",
    worse: ["Being called a liar", "“You could be anybody”", "A no with nothing she can do next"],
  },
  picture: "map pin",
  team: "support",
};
