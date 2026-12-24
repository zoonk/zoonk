import { switchSigning } from "../signing/switch-signing";
import { listMyWork } from "./list-my-work";
import { pickBuddy } from "./pick-buddy";

export const STUDENT_CAPABILITIES = [listMyWork, pickBuddy, switchSigning];
