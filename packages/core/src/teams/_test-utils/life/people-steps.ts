import { type OwnerCase } from "../owner-cases";
import { type Role } from "./life-people";

type By = { by: string };
type About = By & { who: string };
/** Days from today, before it or ahead. */
type InDays = number;
type Brought = { email: boolean; first: InDays | null; name: string };

export type PeopleStep =
  | (About & { day: InDays | null; what: "say their last day" })
  | (About & { day: InDays | null; what: "take out" })
  | (About & { role: Role; what: "change a role" })
  | (About & { what: "bring back" })
  | (By & {
      isLate: boolean;
      left: string[];
      list: string;
      moved: { first: InDays; name: string }[];
      people: Brought[];
      what: "bring a list";
    })
  | (About & { listed: string; what: "say two are one" })
  | (By & { isYes: boolean; names: string[]; what: "answer who asked" })
  | (By & { list: string; what: "undo a list" })
  | (By & { name: string; typed: string; what: "join by a link" })
  | { how: OwnerCase["deletion"]; name: string; what: "delete an account" }
  | { isBanned: boolean; name: string; what: "ban" }
  | { name: string; what: "accept an invitation" }
  /** `typed`: the name they type, which is the line they get on the company's list. */
  | { name: string; typed: string; what: "join by their email" };
