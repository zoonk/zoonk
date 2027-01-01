import { type ReadySituation } from "./ready-situation";

export const hardFeedback: ReadySituation = {
  channels: ["phone", "chat"],
  id: "hard-feedback",
  language: "en",
  page: {
    goals: ["Say what happened, with one example", "Find out why", "Agree on what changes"],
    needsAsking: true,
    offer:
      "November’s was six days late, and finance worked a weekend to fix its own numbers. You can take work off her, get her what she needs from another team, go through it with her once, or move its day. Finance needs it by the 8th.",
    opening: "Hi. You wanted to talk?",
    person: {
      about: "careful, proud of her work",
      age: 29,
      face: "hard-feedback",
      gender: "woman",
      name: "Lina Costa",
      relation: "two years on your team",
    },
    secrets: [
      {
        cues: [
          { moment: "You start", reply: "Polite. You think you know what it’s about" },
          { moment: "They give a real example", reply: "“I know. It’s been a lot”" },
          {
            moment: "They ask what’s been a lot",
            reply: "Paulo gave you a second report in September",
          },
          { moment: "They say it’s no big deal", reply: "“Sure. Okay.” Nothing will change" },
          { moment: "They take the second one away", reply: "Agree on the 8th" },
        ],
        hides:
          "Since September she’s been doing a second report for another manager, Paulo. She thought her boss knew.",
        limit:
          "The report by the 8th, if the second one goes to somebody else. If nothing is taken off her, she says “sure” and it won’t happen.",
      },
      {
        cues: [
          { moment: "You start", reply: "A little defensive" },
          { moment: "They ask why it’s late", reply: "The numbers from sales come two days late" },
          { moment: "They say “you always”", reply: "Go short: “Noted”" },
          { moment: "They offer to talk to sales", reply: "Agree on a day, and mean it" },
          { moment: "They compare you with Marco", reply: "“Then ask Marco” and go" },
        ],
        hides:
          "The numbers from sales reach her late every month, and she’s been covering for them so nobody gets in trouble.",
        limit:
          "The report by the 8th, once her boss says they’ll get her the numbers from sales on time.",
      },
      {
        cues: [
          { moment: "You start", reply: "Quiet. You’re ashamed" },
          {
            moment: "They ask what takes the longest",
            reply: "One table. You redo it three times",
          },
          { moment: "They tell you to be careful", reply: "“I am careful”" },
          { moment: "They offer to do it with you once", reply: "Agree on a day this week" },
          { moment: "They only repeat it was late", reply: "“I heard you” and go" },
        ],
        hides:
          "There’s one table she doesn’t know how to work out. She redoes it three times every month and was ashamed to ask.",
        limit: "The report on time, if somebody goes through that table with her once.",
      },
    ],
    starts: "listening",
    story: "She’s good, and you like her. Her monthly report was late in October and in November.",
    title: "Hard feedback to someone you like",
    wants: "To know if she’s in trouble.",
    worse: ["“You always”", "Anything about her attitude", "Being compared with a colleague"],
  },
  picture: "notepad",
  team: "leads",
};
