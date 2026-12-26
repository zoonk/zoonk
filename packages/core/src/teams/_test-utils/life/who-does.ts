import { type LifeModel } from "./life-model";
import { type Place, type Role } from "./life-people";
import { type Made } from "./make-life";
import {
  FIRST_LETTER,
  FIRST_NAMES,
  LETTERS,
  MOST_AT_ONCE,
  ONE_IN_SEVEN,
  ONE_IN_THREE,
} from "./picks";

/** Two people never sound alike, or a list would rightly ask whether they're one. */
export function newName({ names, random }: Made): string {
  const count = names.length;

  const letters = [count % LETTERS, Math.floor(count / LETTERS)]
    .map((part) => String.fromCodePoint(FIRST_LETTER + part))
    .join("");

  const name = `${random.pick(FIRST_NAMES)} Q${letters}`;
  names.push(name);
  return name;
}

/** Mostly one of those it makes sense for now, and one time in seven anybody. */
export function oneOf(made: Made, fitting: readonly string[]): string {
  const { last, names, random } = made;
  const again = Array.from({ length: fitting.includes(last) ? fitting.length : 0 }, () => last);
  const [first, ...others] = [...fitting, ...again];
  const isOdd = random.between(ONE_IN_SEVEN) === 0;

  return first === undefined || isOdd
    ? random.pick(["Ada", ...names])
    : random.pick([first, ...others]);
}

export const placesOf = ({ life: { model } }: Made, test: (place: Place) => boolean) =>
  model.places.filter((place) => test(place)).map(({ name }) => name);

export const whoIsHere = (made: Made) => oneOf(made, placesOf(made, made.life.model.isHere));

export const whoMay = (made: Made, need: Role = "runs") => {
  const { model } = made.life;

  return oneOf(
    made,
    model.places.flatMap((place) =>
      model.mayAct(place, need) && place.account ? [place.account] : [],
    ),
  );
};

/** Somebody new, or with an account and no place there anymore. */
export function whoJoins(made: Made): string {
  const { model } = made.life;

  const away = [...model.accounts.keys()].filter(
    (name) =>
      model.works(name) &&
      !model.places.some((place) => model.isHere(place) && place.account === name),
  );

  // Whoever the company named already too.
  const named = placesOf(made, (place) => canAccept(model, place));

  return made.random.pick([newName(made), newName(made), oneOf(made, [...away, ...named])]);
}

/** They came by themselves, under another name, and no list has their email yet. */
export const whoJoinedAlone = ({ life: { model } }: Made) =>
  model.places.flatMap((place) =>
    model.isHere(place) &&
    place.account &&
    model.get(place.account) === undefined &&
    // Nor one that somebody agreed on and our job still has to move.
    !model.lists.some(({ people }) => people.some(({ name }) => name === place.account))
      ? [place.account]
      : [],
  );

/** Now and then somebody who's there already, by the email a list has of them or the name they typed. */
export function whoIsListedAgain({ life: { model }, random }: Made): string[] {
  const [first, ...others] = model.places.flatMap((place) =>
    model.isHere(place) &&
    place.isYes &&
    (place.email === place.name || (place.account !== null && place.number === null))
      ? [place.name]
      : [],
  );

  return first !== undefined && random.between(ONE_IN_THREE) === 0
    ? [random.pick([first, ...others])]
    : [];
}

export const canAccept = (model: LifeModel, place: Place) =>
  model.isHere(place) && place.isYes && place.account === null && place.email !== null;

export const several = (made: Made, fitting: readonly string[]) => [
  ...new Set(
    Array.from({ length: made.random.between({ from: 1, to: MOST_AT_ONCE }) }, () =>
      oneOf(made, fitting),
    ),
  ),
];
