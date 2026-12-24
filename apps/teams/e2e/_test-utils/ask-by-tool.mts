import { findTeamsEditor } from "../../../../packages/core/src/teams/access/teams-editor";
import { askForTeam } from "../../../../packages/core/src/teams/ai/request-tools";
import { prisma } from "../../../../packages/db/src/index";

/** What `ask_for_team` answers an AI, printed: the tool itself, for the person and the company it was given. */
const [organizationId = "", userId = "", input = "{}"] = process.argv.slice(2);

const editor = await findTeamsEditor(
  { clientId: "their-ai", organizationId, userId },
  { needsPlan: false, proposes: true, role: "member" },
);

if (editor.status !== "ready") {
  throw new Error(`The company answered ${editor.status}.`);
}

const answer = await askForTeam.run(editor, askForTeam.input.parse(JSON.parse(input)));

if (answer.status !== "ok") {
  throw new Error(JSON.stringify(answer));
}

process.stdout.write(`\n${JSON.stringify(answer.data)}\n`);
await prisma.$disconnect();
