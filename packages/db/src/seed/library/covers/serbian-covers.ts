import { en } from "../../_utils/localize";
import { cover } from "../content";
import { type SeedCovers } from "../types";

export const serbianCovers: SeedCovers = {
  "ask-a-name": cover(
    "name tag",
    en("You've said who you are. Now find out who lives across the hall."),
    en("Names and how you are"),
  ),
  "didnt-understand": cover(
    "radio",
    en("Marko talks fast, and you caught one word. Get him to say it again, slower."),
    en("When you miss a word"),
  ),
  "hello-and-thanks": cover(
    "suitcase",
    en("Your suitcase is heavy, there's no elevator, and Marko holds out a hand."),
    en("Small favors"),
  ),
  "introduce-yourself": cover(
    "apartment building",
    en("Your new neighbor opens the door as you walk by. Say something before it closes."),
    en("Your first hello"),
  ),
  "meeting-someone-new": cover(
    "coffee cup",
    en("The whole conversation, from hello to goodbye, with nobody to help you."),
    en("A first conversation"),
  ),
  "where-is-it": cover(
    "bus",
    en("Your phone is dead and the bus station is close by. The man at the kiosk knows the way."),
    en("Asking the way"),
  ),
};
