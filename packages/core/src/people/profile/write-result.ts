import { type RefusedUsage } from "../../entitlements/contract";
import { type OwnPageChange } from "./contract";

/** A guest has no page until they have an account. */
export type OwnPageRefusal = { status: "accountNeeded" | "unauthorized" };

/** `refused`: words others would see didn't pass the check, in the things `ids` names. */
export type OwnPageWriteResult =
  | OwnPageRefusal
  | RefusedUsage
  | { change: OwnPageChange; status: "saved" }
  | { ids: string[]; status: "refused" }
  | { status: "full" }
  | { status: "notFound" };
