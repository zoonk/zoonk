import { type StudentSignIn } from "@zoonk/core/schools/keys/sign-in-student";
import { type StudentCodeAnswer } from "@zoonk/core/schools/keys/student-door";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { type SentColleague, type answerAsColleague } from "./answer-colleague";
import { type SentFamilyCode, type enterFamily } from "./enter-family";
import {
  type SentCard,
  type SentNumber,
  type SentStudentCode,
  type enterWithEmail,
} from "./enter-student";
import { type SentInvitation, type joinInvited } from "./join-invited";

/** What a child's screen hears. Ways in and out are never Server Actions, whose answer leaving would cut off. */
export type EnterStatus = StudentCodeAnswer["status"] | StudentSignIn["status"];

export function sendCard(body: SentCard) {
  return postToApp<{ status: EnterStatus }>({ body, path: "/api/enter/card" });
}

export function sendNumber(body: SentNumber) {
  return postToApp<{ status: EnterStatus }>({ body, path: "/api/enter/number" });
}

export function sendStudentCode(body: SentStudentCode) {
  return postToApp<Awaited<ReturnType<typeof enterWithEmail>>>({ body, path: "/api/enter/email" });
}

export function sendFamilyCode(body: SentFamilyCode) {
  return postToApp<Awaited<ReturnType<typeof enterFamily>>>({ body, path: "/api/enter/family" });
}

export function sendInvitation(body: SentInvitation) {
  return postToApp<Awaited<ReturnType<typeof joinInvited>>>({ body, path: "/api/enter/join" });
}

export function sendColleagueAnswer(body: SentColleague) {
  return postToApp<Awaited<ReturnType<typeof answerAsColleague>>>({
    body,
    path: "/api/enter/colleague",
  });
}

export function sendLeaving() {
  return postToApp<{ status: "left" }>({ body: {}, path: "/api/enter/leave" });
}

export function sendLeavingEverywhere() {
  return postToApp<{ status: "left" }>({ body: {}, path: "/api/enter/leaveEverywhere" });
}
