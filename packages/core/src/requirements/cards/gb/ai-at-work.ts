import { type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import { UNITED_KINGDOM } from "./places";
import { AI_PLAYBOOK, BUSINESS_AI, UK_GDPR } from "./texts/data";

const guide = (article: string) => ({ article, text: BUSINESS_AI.id });
const playbook = (article: string) => ({ article, text: AI_PLAYBOOK.id });
const gdpr = (article: string) => ({ article, text: UK_GDPR.id });

export const gbAiAtWork: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [playbook("Principle 1"), guide("Understand and manage AI risks")],
      id: "limits",
      words: { en: "What AI can and can’t do, and why it can be wrong" },
    },
    {
      by: "lesson",
      from: [guide("Write effective AI prompts")],
      id: "ask-well",
      words: { en: "How to ask it, and how to make it question your idea" },
    },
    {
      by: "lesson",
      from: [guide("Check AI results")],
      id: "review",
      words: { en: "Checking everything before you use it" },
    },
    {
      by: "lesson",
      from: [guide("Understand and manage AI risks"), gdpr("article 5(1)"), gdpr("article 32(1)")],
      id: "data",
      words: { en: "What never goes into an AI tool, and which tools are allowed" },
    },
    {
      by: "lesson",
      from: [gdpr("articles 22A and 22C")],
      id: "decisions",
      words: {
        en: "Decisions about people: whoever is affected by an important one made only by a machine can ask for a person",
      },
    },
    {
      by: "company",
      from: [guide("Create an AI policy"), playbook("Principle 10")],
      id: "ai-rules",
      todo: { en: "Write your rules on AI" },
      words: {
        en: "Your rules: which tools, what can go into them, how work is checked and when to say AI was used",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "goodPractice",
  before: [silent(BUSINESS_AI)],
  check: [],
  cost: [silent(BUSINESS_AI)],
  groups: [
    {
      again: [silent(BUSINESS_AI)],
      first: [silent(BUSINESS_AI)],
      from: [guide("Build AI skills"), playbook("Principle 9"), gdpr("article 5(1)")],
      holds: [silent(BUSINESS_AI)],
      id: "them",
      lasts: [silent(BUSINESS_AI)],
      starts: [silent(BUSINESS_AI)],
      who: { en: "Whoever uses AI at work" },
    },
  ],
  id: "gb-ai-at-work",
  languages: ["en"],
  lessons: [
    { covers: ["limits"], picture: "dice", title: { en: "Sure of itself, and wrong" } },
    {
      covers: ["ask-well"],
      picture: "speech bubble",
      title: { en: "Ask it to disagree with you" },
    },
    {
      covers: ["data", "ai-rules"],
      picture: "padlock",
      title: { en: "What stays out of the prompt" },
    },
    { covers: ["review"], picture: "magnifying glass", title: { en: "Check before you send" } },
    { covers: ["decisions"], picture: "forked path", title: { en: "When a person has to decide" } },
  ],
  name: { en: "AI at work" },
  needs: [
    { id: "aiTools", words: { en: "The AI tools your people may use, and what for" } },
    { id: "contacts", words: { en: "Who to ask before using a new one" } },
  ],
  notice: [],
  offeredIn: [],
  online: [silent(BUSINESS_AI)],
  places: UNITED_KINGDOM,
  proof: { keepFor: [silent(BUSINESS_AI)], keeps: [silent(BUSINESS_AI)] },
  subject: "aiAtWork",
  texts: [BUSINESS_AI, AI_PLAYBOOK, UK_GDPR],
  who: {
    from: [guide("Build AI skills"), playbook("Principle 9"), gdpr("article 5(1)")],
    words: {
      en: "We found no law in the United Kingdom that orders this training. The government suggests it, in a guide for businesses and in one for its own offices. Data protection law still applies to the personal data people type into an AI tool.",
    },
  },
};
