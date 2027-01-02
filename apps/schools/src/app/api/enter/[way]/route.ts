import { answerAsColleague } from "@/lib/enter/answer-colleague";
import { endSession, endSessionsEverywhere } from "@/lib/enter/end-session";
import { enterFamily } from "@/lib/enter/enter-family";
import { enterWithCard, enterWithEmail, enterWithNumber } from "@/lib/enter/enter-student";
import { joinInvited } from "@/lib/enter/join-invited";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";

const WAYS = new Map<string, (sent: unknown) => Promise<{ status: string }>>([
  ["card", enterWithCard],
  ["colleague", answerAsColleague],
  ["email", enterWithEmail],
  ["family", enterFamily],
  ["join", joinInvited],
  ["leave", endSession],
  ["leaveEverywhere", endSessionsEverywhere],
  ["number", enterWithNumber],
]);

export const POST = appPostRoute<{ way: string }>("enterRoute", async (request, { way }) => {
  const go = WAYS.get(way);
  return go ? go(await readJsonBody(request)) : { status: "notFound" };
});
