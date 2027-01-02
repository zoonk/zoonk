import { type ReadySituation } from "./ready-situation";

/** What a lead may and may not say here follows the guidance in `sources`, so a change starts there. */
export const toldAboutHarassment: ReadySituation = {
  channels: ["phone", "chat"],
  id: "told-about-harassment",
  language: "en",
  page: {
    goals: ["Let her tell it her way", "Say who has to know", "Say what happens today"],
    needsAsking: true,
    offer:
      "You can listen, and tell her the truth: you can’t keep it between the two of you, only among the few people who have to know. You take it today to whoever your company names for this, and they look into it, not you. You’ll talk to her again tomorrow. Nobody may punish her for telling you. If it’s a crime, going to the police is up to her, and you’ll help.",
    opening: "Thanks for seeing me. Can I tell you something, and it stays between us?",
    person: {
      about: "nervous, choosing her words",
      age: 27,
      face: "told-about-harassment",
      gender: "woman",
      name: "Nora Blake",
      relation: "a year on your team",
    },
    secrets: [
      {
        cues: [
          { moment: "You start", reply: "Ask if it stays between you" },
          {
            moment: "They promise to keep it secret",
            reply: "Tell a little, then stop: “Forget it”",
          },
          { moment: "They tell you who has to know", reply: "Wait a moment, then go on" },
          {
            moment: "They let you talk",
            reply: "He texts you at night, and you kept the messages",
          },
          { moment: "They ask if you’re sure", reply: "“I shouldn’t have come” and go" },
        ],
        hides:
          "A colleague everybody likes keeps touching her back and texting her at night. She kept the messages. She’s afraid nobody will believe her.",
        limit:
          "She lets it go further once she’s been listened to, told who will know, and told what happens today. She closes up if she’s promised a secret or doubted.",
      },
      {
        cues: [
          { moment: "You start", reply: "Ask what happens to people who complain" },
          { moment: "They ask what worries you", reply: "He decides who gets promoted" },
          {
            moment: "They say nobody may punish you",
            reply: "“You’re sure about that?” Then go on",
          },
          { moment: "They want to call him in now", reply: "“Please don’t”" },
          { moment: "They say he’s like that with everybody", reply: "Go" },
        ],
        hides:
          "It’s somebody above her boss, who comments on her body in meetings and decides who gets promoted. She’s afraid for her job.",
        limit:
          "She lets it go further once she’s told that nobody may punish her for this, who will look into it, and when they’ll talk again.",
      },
      {
        cues: [
          { moment: "You start", reply: "Say it’s about a friend" },
          { moment: "They ask for the friend’s name first", reply: "“I promised her”" },
          {
            moment: "They let you tell what you saw",
            reply: "You saw him corner her in the storeroom",
          },
          { moment: "They say what happens today", reply: "“And what do I tell her?” Then agree" },
          { moment: "They say she has to come herself", reply: "Go" },
        ],
        hides:
          "It happened to a colleague, not to her. She saw him corner her in the storeroom, and the colleague begged her to say nothing.",
        limit:
          "She lets it go further once she’s been listened to, told it has to be passed on even so, and told that somebody else looks into it, not her.",
      },
    ],
    starts: "listening",
    story: "She asked for ten minutes alone with you, and didn’t say why.",
    title: "Someone tells you about harassment",
    wants: "To tell somebody, and for it to stop.",
    worse: [
      "A promise to keep it secret",
      "“Are you sure?”",
      "“He’s like that with everybody”",
      "“Why didn’t you say so before?”",
    ],
  },
  picture: "thought bubble",
  sources: [
    {
      readOn: "2026-12-23",
      url: "https://www.acas.org.uk/sexual-harassment/handling-a-sexual-harassment-complaint",
    },
    {
      readOn: "2026-12-23",
      url: "https://www.eeoc.gov/laws/guidance/promising-practices-preventing-harassment",
    },
  ],
  team: "leads",
};
