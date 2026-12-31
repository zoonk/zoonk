import { en } from "../../_utils/localize";
import { cover } from "../content";
import { type SeedCovers } from "../types";

export const companyCovers: SeedCovers = {
  "due-date": cover(
    "bicycle",
    en("The bike is fixed, the bill is sent, and nobody said by when."),
    en("Bills with a date"),
  ),
  reminder: cover(
    "telephone",
    en("Call after the date and it sounds like a complaint. Call before and it’s a favor."),
    en("A nudge in time"),
  ),
  "same-day": cover(
    "paint roller",
    en("You finish painting at four and bill three weeks later. By then it’s old news to them."),
    en("Billing right away"),
  ),
};
