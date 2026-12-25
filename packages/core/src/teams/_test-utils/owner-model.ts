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

type Person = { hasAccount: boolean; isThere: boolean; leaves: boolean; role: Role };

const mayPress = ({ hasAccount, isThere, role }: Person) =>
  hasAccount && isThere && role !== "learns";

/** Who owns a company after what each did, by the simplest rules, without asking our code anything. */
export class OwnerModel {
  isClosed = false;
  private readonly people: Map<Name, Person>;

  constructor(team: OwnerCase["team"]) {
    this.people = new Map(
      [...listTeam(team), "Mo" as const].map((name) => [
        name,
        { hasAccount: true, isThere: true, leaves: false, role: PEOPLE[name].role },
      ]),
    );
  }

  listOwners(): Name[] {
    return [...this.people]
      .filter(([, { hasAccount, isThere, role }]) => hasAccount && isThere && role === "owns")
      .map(([name]) => name)
      .toSorted();
  }

  private isLast(name: Name): boolean {
    return this.people.get(name)?.role === "owns" && this.listOwners().every((one) => one === name);
  }

  act({ what, who }: Act, write: OwnerCase["write"]): void {
    const person = this.people.get(who);

    if (!person) {
      return;
    }

    if (what === "deletes") {
      person.hasAccount = false;
      person.role = person.role === "owns" ? "learns" : person.role;

      if (write === "works") {
        this.keepOwned();
      }
    } else if (what === "is taken out") {
      this.leave(who);
    } else if (mayPress(person)) {
      this.press({ what, who }, person);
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

  /** Whoever has run it for the longest, or it closes. */
  keepOwned(): void {
    if (this.listOwners().length > 0) {
      return;
    }

    const next = (["Jo", "Kai"] as const).find((name) => {
      const person = this.people.get(name);
      return person?.hasAccount && person.isThere && person.role === "runs";
    });

    const person = next && this.people.get(next);

    if (person) {
      person.role = "owns";
    } else {
      this.isClosed = true;
    }
  }
}
