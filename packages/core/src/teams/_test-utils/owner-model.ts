import { type Act, type Name, type OwnerCase, listTeam } from "./owner-cases";

type Role = "learns" | "owns" | "runs";

/** The first two own it from their first day. Kai came before Jo and has run it for less time. */
export const PEOPLE: Record<Name, { came: string; role: Role; roleSince: string | null }> = {
  Ada: { came: "2026-01-01", role: "owns", roleSince: null },
  Bo: { came: "2026-01-02", role: "owns", roleSince: null },
  Jo: { came: "2026-02-01", role: "runs", roleSince: "2026-02-10" },
  Kai: { came: "2026-01-05", role: "runs", roleSince: "2026-03-01" },
  Mo: { came: "2026-01-06", role: "learns", roleSince: null },
};

type Person = {
  /** Deleted, or banned for good. */
  account: "banned" | "gone" | "works";
  isThere: boolean;
  leaves: boolean;
  role: Role;
};

const mayPress = ({ account, isThere, role }: Person) =>
  account === "works" && isThere && role !== "learns";

/** Who owns a company after what each did, by the simplest rules, without asking our code anything. */
export class OwnerModel {
  isClosed = false;
  private readonly people: Map<Name, Person>;

  constructor(team: OwnerCase["team"]) {
    this.people = new Map(
      [...listTeam(team), "Mo" as const].map((name) => [
        name,
        { account: "works", isThere: true, leaves: false, role: PEOPLE[name].role },
      ]),
    );
  }

  listOwners(): Name[] {
    return [...this.people]
      .filter(([, person]) => mayPress(person) && person.role === "owns")
      .map(([name]) => name)
      .toSorted();
  }

  private isLast(name: Name): boolean {
    return this.people.get(name)?.role === "owns" && this.listOwners().every((one) => one === name);
  }

  act({ what, who }: Act, deletion: OwnerCase["deletion"]): void {
    const person = this.people.get(who);

    if (!person) {
      return;
    }

    if (what === "deletes") {
      this.delete(person, deletion);
    } else if (what === "is banned for good") {
      person.account = person.account === "works" ? "banned" : person.account;
    } else if (what === "is taken out") {
      this.leave(who);
    } else if (mayPress(person)) {
      this.press({ what, who }, person);
    }
  }

  private delete(person: Person, deletion: OwnerCase["deletion"]): void {
    if (deletion !== "fails") {
      person.account = "gone";
    }

    if (deletion !== "loses what comes after it") {
      this.keepOwned();
    }
  }

  private press({ what, who }: Act, person: Person): void {
    if (what === "leaves tomorrow") {
      person.leaves ||= !this.isLast(who);
    } else if (what === "steps down") {
      person.role = this.isLast(who) ? "owns" : "learns";
    } else {
      this.makeMoOwn(person);
    }
  }

  private makeMoOwn({ role }: Person): void {
    const mo = this.people.get("Mo");

    if (mo && role === "owns") {
      mo.role = "owns";
    }
  }

  private leave(name: Name): void {
    const person = this.people.get(name);

    if (person?.isThere && !this.isLast(name)) {
      person.isThere = false;
      person.role = "learns";
    }
  }

  /** The morning after tomorrow: owners one by one, by who came first here. */
  passLastDays(order: readonly Name[]): void {
    for (const name of order) {
      if (this.people.get(name)?.leaves) {
        this.leave(name);
      }
    }
  }

  /** Whoever's account is gone owns nothing. Then who has run it for the longest does, or it closes. */
  keepOwned(): void {
    for (const person of this.people.values()) {
      person.role = person.account === "gone" && person.role === "owns" ? "learns" : person.role;
    }

    if (this.listOwners().length > 0) {
      return;
    }

    const next = (["Jo", "Kai"] as const).find((name) => {
      const person = this.people.get(name);
      return person && mayPress(person) && person.role === "runs";
    });

    const person = next && this.people.get(next);

    if (person) {
      person.role = "owns";
    } else {
      this.isClosed = true;
    }
  }
}
