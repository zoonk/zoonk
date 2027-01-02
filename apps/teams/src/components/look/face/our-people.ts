import { type DrawnPerson } from "@zoonk/core/teams/pictures/drawn-person";

/** Whom some of our own practices are with, for a page that shows them before anybody made one. */
export const ANGRY_CUSTOMER = {
  age: 58,
  face: "sofa-arrived-torn",
  gender: "woman",
  name: "Diane Foster",
} as const satisfies DrawnPerson;

export const HARD_FEEDBACK = {
  age: 29,
  face: "hard-feedback",
  gender: "woman",
  name: "Lina Costa",
} as const satisfies DrawnPerson;

export const TOO_EXPENSIVE = {
  age: 51,
  face: "too-expensive",
  gender: "woman",
  name: "Helen Brandt",
} as const satisfies DrawnPerson;
