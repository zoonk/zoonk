import { type Criterion } from "@/lib/types";

export const CONVERSATION_SCENARIO_CRITERIA: Criterion[] = [
  {
    expectations: `The call is a real moment from the unit or the chosen situation that a person would handle on the phone, as every call in the app is (the learner calls or is called, is never there in person, and reaches goals a call can reach), uses only what the unit covers, and is everyday and safe. The character fits the place: a common first name where the target variant is spoken, a plausible role, a short place name, and prices or times realistic for that country. The character fits the moment. A service unit (renting, a clinic, a shop, a counter) casts a stranger who works there and meets the learner for the first time. A social unit (making plans, the week or weekend, family, hobbies, catching up) casts someone who already knows the learner: a friend, colleague, neighbor or host family member, never a relative and never someone new, such as a new neighbor met for the first time. Judge the relationship from the role, the situation and the opening line together, in any language: the situation says who they are to the learner, and the opening line sounds like someone who knows them rather than a clerk ("How can I help?"). Every learner of the unit gets the same scenario, so nothing names the learner or assumes facts about their life (their job, family, city or plans) beyond the situation's premise. With someone who knows the learner, the place and situation name no city or neighborhood, since that would be where the learner lives; a street, a café or the building is fine. Each of these breaks the call for the learner: a scenario outside the unit, a learner there in person, a goal a phone call can't reach, a relationship that doesn't fit the moment (a stranger in a social unit, someone who knows the learner in a service unit), or a scenario that names the learner or assumes facts about their life, their city included.`,
    id: "unitFit",
    label: "Fits the unit and real life",
  },
  {
    expectations: `The opening line and hints use words and structures a learner at the given level knows: at A1 and A2 short sentences with the most common words, longer and richer from B1 up. The opening line greets, names who the character is as the one speaking ("this is Sarah", "it's Jake", "田中です", "Sie sprechen mit Anna") or names the place, and invites the learner to talk without answering any objective. It addresses no one by name: "Hi, Emma" or "Hi Emma!" when Emma is the character greets the character itself, and the character can't know the learner's name. Hints are complete sentences the learner could say as they are, covering the objectives. Notice an opening line or hints clearly above the level (the learner can't follow or use them), an opening line that names neither the character nor the place (the learner doesn't know who answered), and an opening line that addresses anyone by name.`,
    id: "level",
    label: "At the learner's level",
  },
  {
    expectations: `2 to 4 objectives, in the order they'd happen, that a learner can reach in 1 to 3 minutes of talk, each checkable from what the learner says (never a feeling or attitude). Labels are 2 to 5 words starting with a verb and descriptions say what to say or find out, never the answer: no value the character's brief holds (a price, a day or time it offers), no choice the learner should make for themselves (which day, what to do) and no hint of the twist. An objective that can't be checked from speech is one the learner can never reach, and a description that gives away an answer, a choice or the twist leaves them nothing to find out.`,
    id: "objectives",
    label: "Objectives",
  },
  {
    expectations: `The character brief is in English and gives the voice model what it needs: personality, every fact the learner may ask about with concrete values, one small twist kept simple at A1 and A2, how to wrap up, and the instruction to speak at the level. The character doesn't do the learner's goals for them. Missing facts the objectives need leave the character unable to answer, so the learner can't finish.`,
    id: "brief",
    label: "Character brief",
  },
  {
    expectations: `Title, situation, role and objective descriptions are in the learner's language, natural and concise; place, opening line, objective labels and hints are in the target language and its variant (US English, Brazilian Portuguese, Mexican Spanish); the brief is in English. No emojis and no em dashes. A field in the wrong language breaks the call for the learner or the voice. Each hint's meaning translates that phrase naturally and faithfully into the learner's language.`,
    id: "languages",
    label: "Right language per field",
  },
];
