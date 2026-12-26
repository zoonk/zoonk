import { listMonths } from "../model-calendar";
import { keyOf } from "../model-plans";
import { PlanModel } from "../plan-model";
import { type Listed, type Place, type Role, holds, newPlace } from "./life-people";

export type Said = "forbidden" | "notFound" | "ready" | "refused" | "unauthorized";
export type Entered = "closed" | "in" | "needsPlan" | "notYet" | "taken";

const MORNING = 600;

type Account = "banned" | "gone" | "works";

const isSame = (a: string | null, b: string | null) => a !== null && a === b;

/** Since when somebody has run it: the day they got the role, or came with it. */
function sinceOf({ roleSince, stays }: Place): string {
  const came = stays.at(-1)?.from ?? "";
  return latest(came, roleSince ?? came);
}

const latest = (...days: string[]) => days.toSorted().at(-1) ?? "";

/**
 * A company by what we promise it: who's there on each day, who can act for it, and, by `PlanModel`, what each day
 * costs. It's told what somebody did and never asks our code what came of it.
 */
export class LifeModel {
  /** It closed since nobody was left to own it, so a colleague can open it again. */
  isAbandoned = false;
  readonly accounts = new Map<string, Account>([["Ada", "works"]]);
  /** When it closed each time, by the count. */
  readonly closings: number[] = [];
  /** All that happened, in order. */
  count = 1;
  /** How many times two entries of somebody became one. */
  joined = 0;
  lists: Listed[] = [];
  minute = MORNING;
  places: Place[];
  readonly plan: PlanModel;

  constructor(today: string, personCents: number) {
    this.plan = new PlanModel([], today);
    this.plan.personCents = personCents;

    this.places = [
      newPlace("Ada", {
        account: "Ada",
        email: "Ada",
        role: "owns",
        stays: [{ from: today, openedAt: 0, to: null }],
      }),
    ];
  }

  get today(): string {
    return this.plan.today;
  }

  get(name: string): Place | undefined {
    const named = this.places.filter((place) => place.name === name);
    return named.find((place) => this.isHere(place)) ?? named[0];
  }

  byId = (id: string): Place | undefined => this.places.find((place) => place.id === id);

  /** Whose entry this is, or was. One nobody has anymore came with a list that somebody undid. */
  whoIs = (id: string): string =>
    this.places.find((place) => place.id === id || place.was.includes(id))?.id ?? "undone";

  works = (account: string | null) => account !== null && this.accounts.get(account) === "works";

  /** Until midnight after their last day, whether or not anything of ours looked. */
  isHere = ({ isOut, last }: Place) => !isOut && (last === null || last >= this.today);

  isIn = (place: Place) => this.isHere(place) && place.stays.at(-1)?.to === null;

  /** Whoever the company said yes to, with an account of their own or without one. */
  listLetIn = ({ hasAccount }: { hasAccount: boolean }): Place[] =>
    this.places.filter(
      (place) => this.isHere(place) && place.isYes && (place.account !== null) === hasAccount,
    );

  mayAct = (place: Place, need: Role) =>
    this.isIn(place) && this.works(place.account) && holds(place.role, need);

  listOwners(): Place[] {
    return this.places.filter((place) => this.mayAct(place, "owns"));
  }

  /** Somebody else who owns it and has no last day. */
  hasOtherOwner(...places: readonly Place[]): boolean {
    return this.listOwners().some((one) => one.last === null && !places.includes(one));
  }

  /** What `PlanModel` counts by: whoever's last day passed was there until it. */
  countPeople(): void {
    this.plan.people.clear();

    for (const place of this.places) {
      this.plan.people.set(place.id, [
        ...(this.plan.people.get(place.id) ?? []),
        ...place.past,
        ...place.stays.map((stay) => ({
          ...stay,
          to: stay.to ?? (this.isHere(place) ? null : place.last),
        })),
      ]);
    }
  }

  /** Of the month that's going on. Without a plan it's the first one that another plan could have. */
  findFirstDay(): string {
    return this.findMonth()?.from ?? this.plan.getFirstStart();
  }

  private isTaken(place: Place): boolean {
    return (
      place.isOut &&
      this.places.some(
        (other) =>
          other !== place &&
          this.isHere(other) &&
          (isSame(other.account, place.account) ||
            isSame(other.email, place.email) ||
            isSame(other.number, place.number)),
      )
    );
  }

  /** One alone is free. The second waits for a plan, and nobody comes before their first day or without a yes. */
  enter(place: Place, { isOwner = false } = {}): Entered {
    const { today } = this;
    const stay = place.stays.at(-1);

    if (!place.isOut && stay?.to === null) {
      return "in";
    }

    if (!place.isYes || (place.first !== null && place.first > today)) {
      return "notYet";
    }

    if (this.isTaken(place)) {
      return "taken";
    }

    if (this.plan.isClosed) {
      return "closed";
    }

    if (!isOwner && !this.plan.isOpen() && this.places.some((other) => this.isIn(other))) {
      return "needsPlan";
    }

    // Out and in again on one day is one day.
    if (stay?.to && stay.to >= today) {
      stay.to = null;
    } else {
      place.stays.push({ from: today, openedAt: this.count, to: null });
    }

    this.count += 1;
    place.isOut = false;
    return "in";
  }

  /** The day they leave counts, whole, and nobody leaves before they came. */
  leave(place: Place, day = this.today): void {
    const stay = place.stays.at(-1);

    if (stay?.to === null) {
      stay.to = latest(stay.from, day);
    }

    Object.assign(place, { isOut: true, last: null, role: "learns", roleSince: null });
  }

  /** Back from having left. Whoever can't come in yet waits, as anybody does. */
  comeBack(place: Place): Entered {
    const entered = this.enter(place);

    if (entered === "needsPlan" || entered === "notYet") {
      place.isOut = this.isTaken(place);
      return place.isOut ? "taken" : entered;
    }

    return entered;
  }

  /** Everybody who waited, once there's a plan. */
  letWaitingIn(): void {
    if (!this.plan.isOpen()) {
      return;
    }

    for (const place of this.places) {
      if (this.isHere(place) && !this.isIn(place)) {
        this.enter(place);
      }
    }
  }

  /** Who's next: whoever stays before whoever leaves, and then who has run it for the longest. */
  private listNext(): Place[] {
    return this.places
      .filter((place) => this.mayAct(place, "runs") && place.role === "runs")
      .toSorted(
        (a, b) =>
          Number(a.last !== null) - Number(b.last !== null) ||
          sinceOf(a).localeCompare(sinceOf(b)) ||
          (a.stays.at(-1)?.from ?? "").localeCompare(b.stays.at(-1)?.from ?? "") ||
          a.id.localeCompare(b.id),
      );
  }

  own(place: Place): void {
    const { today } = this;

    Object.assign(place, {
      first: place.first !== null && place.first > today ? today : place.first,
      isYes: true,
      last: null,
      role: "owns",
      roleSince: today,
    });

    this.enter(place, { isOwner: true });
  }

  /** Our jobs do once nobody owns it, or somebody's account is gone. */
  settleIfNeeded(): void {
    if (
      this.listOwners().length === 0 ||
      this.places.some(({ account }) => account !== null && this.accounts.get(account) === "gone")
    ) {
      this.settle();
    }
  }

  /** Nobody owns it anymore: somebody who runs it does from now, or whoever waited to, or it closes for good. */
  settle(): void {
    for (const place of this.places) {
      if (!place.isOut && !this.isHere(place)) {
        this.leave(place, place.last ?? this.today);
      }
    }

    const isOwned = this.listOwners().length > 0;

    const gone = this.places.filter(
      ({ account }) => account !== null && this.accounts.get(account) === "gone",
    );

    for (const place of gone) {
      place.account = null;
      place.role = place.role === "owns" ? "learns" : place.role;
    }

    if (isOwned) {
      return;
    }

    const [next] = this.listNext();

    if (next) {
      this.own(next);
      return;
    }

    for (const place of gone.filter(({ isOut }) => !isOut)) {
      this.leave(place);
      place.email = null;
    }

    const [waits] = this.plan.isClosed ? [] : this.listWaiting();

    if (waits) {
      this.own(waits);
    } else {
      this.isAbandoned ||= !this.plan.isClosed;
      this.close();
    }
  }

  /** Nothing it had is on again. */
  open(): void {
    this.plan.open();
    this.isAbandoned = false;
    this.count += 1;
  }

  private listWaiting(): Place[] {
    return this.places
      .filter(
        (place) =>
          this.isHere(place) &&
          !this.isIn(place) &&
          place.isYes &&
          this.works(place.account) &&
          holds(place.role, "runs"),
      )
      .toSorted((a, b) => a.role.localeCompare(b.role));
  }

  /** Every plan it had is over at that moment. */
  close(): void {
    if (this.plan.isClosed) {
      return;
    }

    const next = this.plan.getNext();
    const running = this.plan.getRunning();

    if (next) {
      next.isTakenBack = true;
    }

    if (running) {
      running.closedAt = this.count;
      running.endedOn = this.today;
    }

    this.closings.push(this.count);
    this.plan.close(this.count);
    this.count += 1;
  }

  /**
   * What somebody presses: settled first when it changes who's there or who may do what. One that's refused leaves
   * nothing of it, and our job settles it then.
   */
  press(
    account: string,
    { isSettled = true, need }: { isSettled?: boolean; need: Role },
    run: (actor: Place) => Said,
  ): Said {
    if (!this.works(account)) {
      return "unauthorized";
    }

    const before = structuredClone(this.places);
    const plan = isSettled ? this.keepPlan() : null;

    if (isSettled) {
      this.settle();
    }

    const actor = this.places.find((place) => place.account === account && this.isIn(place));

    if (!actor) {
      return "notFound";
    }

    if (!holds(actor.role, need)) {
      return "forbidden";
    }

    const said = run(actor);

    if (said !== "ready") {
      this.places = before;
      plan?.();
    }

    return said;
  }

  /** Puts the plan back as it was. Settling can only have closed it. */
  private keepPlan(): () => void {
    const { card, cards, contracts, isClosed } = this.plan;
    const kept = [...cards, ...contracts].map((one) => [one, structuredClone(one)] as const);

    return () => {
      this.plan.card = card;
      this.plan.isClosed = isClosed;

      for (const [one, before] of kept) {
        Object.assign(one, before, { closedAt: before.closedAt });
      }
    };
  }

  isWaitingToday(place: Place): boolean {
    return this.isHere(place) && !this.isIn(place) && place.isYes && place.first === this.today;
  }

  /** The plan it has, with the first day of its month. */
  findMonth(): { from: string; plan: string } | null {
    const plan = this.plan.getRunning() ?? this.plan.card;
    const bought = plan && "method" in plan ? plan.bought : undefined;

    // One that isn't paid, or that our team paused, goes on: its days until then are still asked for.
    return plan && !this.plan.isClosed && !("knownFrom" in plan && plan.knownFrom === null)
      ? {
          // A card bought on another plan's last day has none of its own before the next.
          from: latest(
            listMonths(plan.from, this.today, bought).at(-1)?.from ?? plan.from,
            "method" in plan ? this.plan.getFirstDay(plan) : plan.from,
          ),
          plan: keyOf(plan),
        }
      : null;
  }
}
