import { type ReadySituation } from "./ready-situation";

export const firstCall: ReadySituation = {
  channels: ["phone", "chat"],
  id: "first-call",
  language: "en",
  page: {
    goals: ["Say why you called her", "Ask about her clinic", "Ask for one small next step"],
    needsAsking: true,
    offer:
      "With your software patients book and move their own visits online, and get a reminder the day before. It costs $90 a month, and your team sets it up in two days. You can show it in 15 minutes, or give her a month free beside her paper book.",
    opening: "Lin Dental, this is Grace. I have a patient in a minute.",
    person: {
      about: "busy, gives you a minute",
      age: 45,
      face: "first-call",
      gender: "woman",
      name: "Grace Lin",
      relation: "runs a dental clinic, doesn’t know you",
    },
    secrets: [
      {
        cues: [
          { moment: "You start", reply: "“I have a patient in a minute”" },
          { moment: "They ask how booking works today", reply: "Six people a week don’t show up" },
          { moment: "They list what it does", reply: "“Send me an email”" },
          { moment: "They talk about the empty chairs", reply: "Say yes to 15 minutes" },
          { moment: "They ask for an hour", reply: "Hang up" },
        ],
        hides:
          "Six people a week don’t show up, and every empty chair costs her $150. She hasn’t told anybody she’s looking for a way out.",
        limit:
          "Fifteen minutes this week, if it’s about the people who don’t show up. Not for software in general.",
      },
      {
        cues: [
          { moment: "You start", reply: "“We’re happy with paper”" },
          { moment: "They ask why paper", reply: "The last program lost a whole day of visits" },
          { moment: "They say theirs never fails", reply: "“That’s what the others said”" },
          {
            moment: "They offer a month beside the paper",
            reply: "Ask who sets it up, then say yes",
          },
          { moment: "They push for a switch", reply: "Hang up" },
        ],
        hides:
          "She tried a program two years ago. It lost a whole day of visits, and she phoned forty people to say sorry.",
        limit: "A free month with her paper book still beside it. Never a switch.",
      },
      {
        cues: [
          { moment: "You start", reply: "Distracted. The phone rings behind you" },
          {
            moment: "They ask who answers the phone",
            reply: "She leaves on the 15th, and there’s nobody",
          },
          { moment: "They say what it costs first", reply: "“Not now”" },
          { moment: "They say two days", reply: "“Two days? Really?” Then say yes" },
          { moment: "They ask you to call back", reply: "“I won’t” and hang up" },
        ],
        hides:
          "The person who answers her phone leaves on the 15th, and she has found nobody. She’s been answering it between patients.",
        limit:
          "Something running before the 15th that she doesn’t have to set up herself, and to see it once first.",
      },
    ],
    starts: "annoyed",
    story:
      "You’re calling her for the first time. Her clinic books its patients by phone, on paper. You have about a minute, and she won’t pick up a second time.",
    title: "The first call to a new customer",
    wants: "To get back to her patients.",
    worse: [
      "“When can I call you back?”",
      "A list of what it does",
      "Being asked for more than fifteen minutes",
    ],
  },
  picture: "telephone",
  team: "sales",
};
