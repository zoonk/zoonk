import { type ReadySituation } from "./ready-situation";

export const noToARaise: ReadySituation = {
  channels: ["phone", "chat"],
  id: "no-to-a-raise",
  language: "en",
  page: {
    goals: ["Say no, with the real reason", "Ask what’s behind it", "Say what would change it"],
    needsAsking: true,
    offer:
      "It’s a no for now: there’s no money for raises before July, and you can’t promise July. You can give him the new project to lead, have his pay compared with others in the same job by the end of January, and write down by Friday what would make the case for him.",
    opening: "So, did you get to look at what I asked?",
    person: {
      about: "calm, and he means it",
      age: 36,
      face: "no-to-a-raise",
      gender: "man",
      name: "Omar Haddad",
      relation: "three years on your team",
    },
    secrets: [
      {
        cues: [
          { moment: "You start", reply: "Calm. You practiced this" },
          { moment: "They say maybe", reply: "“So that’s a yes for July?”" },
          {
            moment: "They ask what’s behind it",
            reply: "Another company wants an answer on Monday",
          },
          {
            moment: "They say no, why, and what next in writing",
            reply: "“Okay. I can wait for that”",
          },
          { moment: "They say money isn’t everything", reply: "“It is on Monday” and go" },
        ],
        hides:
          "Another company offered him more, and he has to answer on Monday. He’d rather stay.",
        limit:
          "He stays after a clear no, the real reason, and what would change it in writing before Monday.",
      },
      {
        cues: [
          { moment: "You start", reply: "Stiff. Something bothers you" },
          {
            moment: "They ask why now",
            reply: "Somebody new earns more than you for the same job",
          },
          { moment: "They say you can’t talk about that", reply: "“But it’s true?”" },
          {
            moment: "They say they’ll have it checked, by a day",
            reply: "“Then I’ll wait for that day”",
          },
          { moment: "They say everybody’s in the same boat", reply: "Go" },
        ],
        hides:
          "He found out that somebody who started in June earns more than him for the same job.",
        limit:
          "A no for now, with a day by which his pay will be compared with others in the same job.",
      },
      {
        cues: [
          { moment: "You start", reply: "Tired of asking" },
          {
            moment: "They ask what he’s hoping for",
            reply: "Nobody has said what comes next for you",
          },
          { moment: "They only talk about money", reply: "“It isn’t really the money”" },
          { moment: "They offer the project to lead", reply: "Ask when it starts, then say yes" },
          {
            moment: "They say they’ll think of something",
            reply: "“You said that last year” and go",
          },
        ],
        hides:
          "It isn’t really the money. In three years nobody has told him what comes next for him here.",
        limit: "A clear no to the raise, and one real step now, such as something to lead.",
      },
    ],
    starts: "listening",
    story: "Last week he asked you for 15% more. He does good work.",
    title: "No to a raise",
    wants: "15% more.",
    worse: [
      "“Money isn’t everything”",
      "A maybe that sounds like a yes",
      "“You should be glad to have a job”",
    ],
  },
  picture: "piggy bank",
  team: "leads",
};
