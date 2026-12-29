import { en } from "../../_utils/localize";
import { cover } from "../content";
import { type SeedCovers } from "../types";

export const serbianCovers: SeedCovers = {
  "hello-and-thanks": cover(
    "bread loaf",
    en("The baker greets you and hands you the bread. Say something back."),
    en("Your first greetings"),
  ),
  "introduce-yourself": cover(
    "dinner table",
    en("Someone at the table asks who you are, and everyone stops eating to hear it."),
    en("Who you are"),
  ),
  "where-is-it": cover(
    "bus",
    en("Your phone is dead and the bus station is close by. The man at the kiosk knows the way."),
    en("Asking the way"),
  ),
};
