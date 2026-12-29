import { type Criterion } from "@/lib/types";

export const CONVERSATION_SCENARIO_CRITERIA: Criterion[] = [
  {
    expectations: `The call is a real moment from the unit or the chosen situation that a person would handle on the phone, as every call in the app is (the learner makes the call and is never there in person, so the situation tells them who to call and never says someone calls them), uses only what the unit covers, and is everyday and safe. The character fits the place: a common first name where the target variant is spoken, a plausible role, a short place name, and prices or times realistic for that country. The character fits the moment. A service unit (renting, a clinic, a shop, a counter) casts a stranger who works there and meets the learner for the first time. A social unit (making plans, the week or weekend, family, hobbies, catching up) casts someone who already knows the learner: a friend, colleague, neighbor or host family member, never a relative and never someone new, such as a new neighbor met for the first time. Judge the relationship from the role, the situation and the opening line together, in any language: the situation says who they are to the learner, and the opening line sounds like someone who knows them rather than a clerk ("How can I help?"). Every learner of the unit gets the same scenario, so nothing names the learner or assumes facts about their life (their job, family, city or plans) beyond the situation's premise. With someone who knows the learner, the place and situation name no city or neighborhood, since that would be where the learner lives; a street, a café or the building is fine. Each of these breaks the call for the learner: a scenario outside the unit, a learner there in person, a relationship that doesn't fit the moment (a stranger in a social unit, someone who knows the learner in a service unit), or a scenario that names the learner or assumes facts about their life, their city included.`,
    id: "unitFit",
    label: "Fits the unit and real life",
  },
  {
    expectations: `The opening line and hints use words and structures a learner at the given level knows: at A1 and A2 short sentences with the most common words, longer and richer from B1 up. The opening line greets, names who the character is as the one speaking ("this is Sarah", "it's Jake", "田中です", "Sie sprechen mit Anna") or names the place, and invites the learner to talk with one easy question. It addresses no one by name: "Hi, Emma" or "Hi Emma!" when Emma is the character greets the character itself, and the character can't know the learner's name. Hints are complete sentences the learner could say as they are, without prescribing a sequence. Notice an opening line or hints clearly above the level (the learner can't follow or use them), an opening line that names neither the character nor the place (the learner doesn't know who answered), and an opening line that addresses anyone by name.`,
    id: "level",
    label: "At the learner's level",
  },
  {
    expectations:
      "One open subject, never a checklist or an agenda, even inside the character brief. An errand stays an errand, with a real reason to call. A chat lets the learner answer simply and follow their interests.",
    id: "topic",
    label: "One open topic",
  },
  {
    expectations:
      "The private brief is in English, with enough concrete facts for natural answers. The character leads with one easy question at a time, follows what the learner says and never demands a task, a twist or a decision.",
    id: "brief",
    label: "Character brief",
  },
  {
    expectations: `Title, situation, and role are in the learner's language, natural and concise; place, opening line and hints are in the target language and its variant (US English, Brazilian Portuguese, Mexican Spanish); the brief is in English. No emojis and no em dashes. A field in the wrong language breaks the call for the learner or the voice. Each hint's meaning translates that phrase naturally and faithfully into the learner's language.`,
    id: "languages",
    label: "Right language per field",
  },
];
