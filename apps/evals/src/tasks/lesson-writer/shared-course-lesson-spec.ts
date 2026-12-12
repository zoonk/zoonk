import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";

/** The plan the lesson-spec eval wrote for a course learners of every country share (12 Dec 2026). */
export const SHARED_COMMERCIAL_EMAIL_SPEC: LessonSpec = {
  canDo: "Check whether an email offer is ready to send",
  description:
    "Check location-specific marketing email rules, clear sender details, and a working way to stop future offers.",
  estimatedMinutes: 5,
  screens: [
    {
      activityTemplate: null,
      brief:
        "Leah receives another sale email after asking the store to stop, even though every message has a stop link. What must a business check beyond how its email looks?",
      kind: "hook",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "A store receipt tells you which business took your money; an email offer should make its real sender just as clear. Commercial email means email mainly promoting products or services.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Ask: 'A store starts emailing buyers abroad while keeping its office at home; what happens to its legal checks?' Options: 'Check its home location only' and 'Check its home and buyers’ locations'; the second is correct, while the first reflects the tempting belief that only the sending location matters.",
      kind: "guess",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Check marketing email requirements where your business operates and where recipients are located, rather than assuming the sender’s rules are enough. Leah’s store must check applicable rules for its overseas buyers before sending.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Having an email address does not automatically establish permission to send offers: applicable rules determine whether permission is needed and what counts. An address supplied for a receipt is not, by itself, proof of permission for promotions.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "A store wants to email promotions to addresses collected only for delivery updates; ask what it should do first. Correct: 'Verify permission under applicable rules'; tempting wrong answer: 'Send because they are customers.'",
      kind: "check",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Include the business contact details that applicable rules require; a reply email address is not automatically enough. If a postal address is required, adding only 'Reply with questions' leaves that requirement unmet.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "An unsubscribe option lets recipients ask to stop marketing emails, and it should be easy to use. A clear 'Stop marketing emails' link should not force someone to sign in or pay.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "An email’s stop link opens an account-login page, but the recipient has forgotten the password; ask which fix addresses the problem. Correct: 'Allow stopping without login'; tempting wrong answer: 'Add password-reset instructions.'",
      kind: "check",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "A stop request must change who receives future marketing, not merely display a confirmation page. For Leah’s request to stop all offers, record the request across the store’s marketing lists and honor it within the applicable deadline.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Work through Leah’s stop request: record that she wants no marketing, then exclude her address from both the weekly-offer list and the sale-reminder list. Check the next scheduled audience to confirm her address is excluded.",
      kind: "workedExample",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "A buyer requested no more marketing, but a copied campaign list still includes their address; ask what must happen before sending. Correct: 'Exclude the address'; tempting wrong answer: 'Send because this is a different list.'",
      kind: "check",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "You review a sale email from 'Account Security' whose body never identifies the seller; required contact details, permission checks, and stop controls are otherwise confirmed. Ask which change is needed before approval: 'Identify the real business' is correct; 'Make the offer button larger' is the tempting distraction.",
      kind: "application",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
  ],
  skills: [
    {
      description:
        "Check applicable marketing email requirements and verify sender identity, required contact details, and effective stop controls before sending.",
      example:
        "Hold a sale email when its stop link works but the next scheduled audience still includes people who requested no more marketing.",
      hard: true,
      name: "Check commercial email requirements",
      topic: "Commercial email compliance",
      useCase: "Review an acquisition campaign before approving its email audience and message.",
    },
  ],
  title: "Commercial email requirements",
};
