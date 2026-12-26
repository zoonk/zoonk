import { defineRule } from "@oxlint/plugins";

/** Core's folders about what somebody learns on their own Zoonk. */
const OWN_FOLDERS = [
  "certificates",
  "checkpoints",
  "completed-lessons",
  "goals",
  "learner",
  "lesson-questions",
  "memory",
  "milestones",
  "mistakes",
  "onboarding-missions",
  "plans",
  "profile",
  "progress",
  "saved-lessons",
  "sessions",
  "spoken-takes",
  "stats",
  "stops",
].join("|");

const OWN_MODULE = new RegExp(`^(?:@zoonk/core|(?:\\.\\./)+)/?(?:${OWN_FOLDERS})/`, "u");

/** In those folders, and about nobody: the instant of the request, a code drawn at random and how one is typed. */
const NOBODYS = [
  "/certificates/_utils/certificate-code",
  "/certificates/certificate-contract",
  "/learner/facts/request-instant",
];

const CLIENTS = new Set(["db", "prisma", "transaction", "tx"]);

const OWN_TABLES = new Set([
  "attempt",
  "certificate",
  "dailyProgress",
  "examResult",
  "goal",
  "goalSource",
  "languageConversation",
  "languageSkillLevel",
  "learnerCondition",
  "learnerLanguage",
  "learnerMindMap",
  "learnerSaying",
  "learnerSkill",
  "learnerSource",
  "learnerWord",
  "learningEvent",
  "lessonQuestion",
  "lessonQuestionThread",
  "memoryFact",
  "milestone",
  "mindMap",
  "mistake",
  "mockExam",
  "onboardingDraft",
  "plan",
  "planItem",
  "profileAnswer",
  "savedLesson",
  "savedMindMap",
  "spokenTake",
  "studySession",
  "usageRecord",
  "userLearningProfile",
  "userProgress",
]);

function isTypeOnly(node) {
  return (
    node.importKind === "type" ||
    (node.specifiers.length > 0 &&
      node.specifiers.every((specifier) => specifier.importKind === "type"))
  );
}

function isOwnModule(source) {
  return (
    typeof source === "string" &&
    OWN_MODULE.test(source) &&
    !NOBODYS.some((end) => source.endsWith(end))
  );
}

export default defineRule({
  createOnce(context) {
    return {
      ImportDeclaration(node) {
        if (isOwnModule(node.source.value) && !isTypeOnly(node)) {
          context.report({ messageId: "own", node });
        }
      },

      ImportExpression(node) {
        if (node.source.type === "Literal" && isOwnModule(node.source.value)) {
          context.report({ messageId: "own", node });
        }
      },

      MemberExpression(node) {
        if (
          node.object.type === "Identifier" &&
          CLIENTS.has(node.object.name) &&
          !node.computed &&
          OWN_TABLES.has(node.property.name)
        ) {
          context.report({ messageId: "own", node });
        }
      },
    };
  },
  meta: {
    docs: { description: "A company's space never reads what somebody learns on their own Zoonk." },
    messages: {
      own: "This is somebody's own Zoonk, which no page, file, bill or AI of a company may read, even to show it to them here: a page in the company's space would then hold it. Send them to zoonk.com, or keep what this needs on `TeamsOwnPart` (packages/core/src/teams/AGENTS.md).",
    },
    schema: [],
    type: "problem",
  },
});
