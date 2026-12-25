import { type Act, type Name, type OnList, type OwnerCase, listTeam } from "./owner-cases";

type Role = "learns" | "owns" | "runs";

type Came = { came: string | null; role: Role; roleSince: string | null };

/**
 * The first two own it from their first day. Kai came before Jo and has run it for less time. Lu was asked to own it
 * too, and waits for a place.
 */
export const PEOPLE: Record<OnList, Came> = {
  Ada: { came: "2026-01-01", role: "owns", roleSince: null },
  Bo: { came: "2026-01-02", role: "owns", roleSince: null },
  Jo: { came: "2026-02-01", role: "runs", roleSince: "2026-02-10" },
  Kai: { came: "2026-01-05", role: "runs", roleSince: "2026-03-01" },
  Lu: { came: null, role: "owns", roleSince: null },
  Mo: { came: "2026-01-06", role: "learns", roleSince: null },
};

type Person = {
  /** Deleted, or banned for good. */
  account: "banned" | "gone" | "works";
  isThere: boolean;
  leaves: boolean;
  role: Role;
  /** They said yes, and there's no place for them. */
  waits: boolean;
};

const mayPress = ({ account, isThere, role }: Person) =>
  account === "works" && isThere && role !== "learns";

/** Who owns a company after what each did, by the simplest rules, without asking our code anything. */
export class OwnerModel {
  isClosed = false;
  private readonly people: Map<Name, Person>;
  private hasZoeAccount = true;

  constructor(team: OwnerCase["team"]) {
    this.people = new Map(
      [...listTeam(team), "Mo" as const].map((name) => [
        name,
        {
          account: "works",
          isThere: PEOPLE[name].came !== null,
          leaves: false,
          role: PEOPLE[name].role,
          waits: PEOPLE[name].came === null,
        },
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

    if (what === "asks by their domain") {
      this.askByDomain();
      return;
    }

    if (what === "accepts an invitation to own it") {
      this.acceptInvitation();
      return;
    }

    if (who === "Zoe" && deletion !== "fails") {
      this.hasZoeAccount &&= what !== "deletes";
    }

    if (!person) {
      return;
    }

    if (what === "deletes") {
      this.delete(person, deletion);
    } else if (what === "is let back") {
      person.account = person.account === "banned" ? "works" : person.account;
    } else if (what === "is banned for good") {
      person.account = person.account === "works" ? "banned" : person.account;
    } else if (what === "is taken out") {
      this.leave(who);
    } else if (mayPress(person)) {
      this.press({ what, who }, person);
    }
  }

  /** Lu, and then Nia, while it's open. */
  private findWaiting(): Person | null {
    const waiting = (["Lu", "Nia"] as const)
      .flatMap((name) => this.people.get(name) ?? [])
      .find(({ account, waits }) => waits && account === "works");

    return this.isClosed ? null : (waiting ?? null);
  }

  /** What nobody runs anymore is settled first, and one that closed takes nobody in. There's no plan, so she waits. */
  private acceptInvitation(): void {
    this.keepOwned();

    if (!this.isClosed) {
      this.people.set("Nia", {
        account: "works",
        isThere: false,
        leaves: false,
        role: "owns",
        waits: true,
      });
    }
  }

  /** Somebody who runs it or waited to gets it first. With nobody it's hers. Else she waits for a yes nobody gives. */
  private askByDomain(): void {
    if (!this.hasZoeAccount) {
      return;
    }

    this.keepOwned();

    if ([...this.people.values()].some((person) => mayPress(person))) {
      return;
    }

    this.isClosed = false;

    this.people.set("Zoe", {
      account: "works",
      isThere: true,
      leaves: false,
      role: "owns",
      waits: false,
    });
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

    if (person && (person.isThere || person.waits) && !this.isLast(name)) {
      person.isThere = false;
      person.waits = false;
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

    const next = (["Jo", "Kai"] as const)
      .flatMap((name) => this.people.get(name) ?? [])
      .find((person) => mayPress(person) && person.role === "runs");

    const person = next ?? this.findWaiting();

    if (person) {
      Object.assign(person, { isThere: true, role: "owns", waits: false });
    } else {
      this.isClosed = true;
    }
  }
}
