import { seeClassGoal } from "../goal/class-goal";
import { switchSigning } from "../signing/switch-signing";
import { listMyWork } from "./list-my-work";
import { seeCertificates, takeCertificate } from "./own-certificates";
import { pickBuddy } from "./pick-buddy";

export const STUDENT_CAPABILITIES = [
  listMyWork,
  pickBuddy,
  seeCertificates,
  seeClassGoal,
  switchSigning,
  takeCertificate,
];
