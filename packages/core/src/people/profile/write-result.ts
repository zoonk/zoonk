import { type RefusedUsage } from "../../entitlements/contract";
import { type RefusedWords } from "../safety/refused-words";
import { type OwnPageChange } from "./contract";

/** A guest has no page until they have an account. */
export type OwnPageRefusal = { status: "accountNeeded" | "unauthorized" };

/** `refused`: words others would see didn't pass the check. */
export type OwnPageWriteResult =
  | OwnPageRefusal
  | RefusedUsage
  | { change: OwnPageChange; status: "saved" }
  | RefusedWords
  | { status: "full" }
  | { status: "notFound" };
