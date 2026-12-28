import { type RefusedUsage } from "../../entitlements/contract";
import { type OwnPageChange } from "./contract";
import { type OwnPageRefusal } from "./get-own-page";

/** `refused`: words others would see didn't pass the check, in the things `ids` names. */
export type OwnPageWriteResult =
  | OwnPageRefusal
  | RefusedUsage
  | { change: OwnPageChange; status: "saved" }
  | { ids: string[]; status: "refused" }
  | { status: "full" }
  | { status: "notFound" };
