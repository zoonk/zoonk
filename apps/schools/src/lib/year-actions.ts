"use server";

import { runChange } from "@/lib/run-change";
import {
  addSchoolDays,
  removeSchoolDays,
  setHolidayDate,
} from "@zoonk/core/schools/years/change-days";
import {
  setDayLength,
  setSchoolCycle,
  setYearDates,
  splitYear,
} from "@zoonk/core/schools/years/change-year";
import { makeNextYear } from "@zoonk/core/schools/years/next-year";
import {
  closeSchoolYear,
  dropDraftYear,
  openSchoolYear,
  startSchoolYear,
} from "@zoonk/core/schools/years/open-and-close";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function addDaysAction(sent: Unchecked<z.input<typeof addSchoolDays.input>>) {
  return runChange(addSchoolDays, sent);
}

export async function removeDaysAction(sent: Unchecked<z.input<typeof removeSchoolDays.input>>) {
  return runChange(removeSchoolDays, sent);
}

export async function setHolidayAction(sent: Unchecked<z.input<typeof setHolidayDate.input>>) {
  return runChange(setHolidayDate, sent);
}

export async function setDatesAction(sent: Unchecked<z.input<typeof setYearDates.input>>) {
  return runChange(setYearDates, sent);
}

export async function splitYearAction(sent: Unchecked<z.input<typeof splitYear.input>>) {
  return runChange(splitYear, sent);
}

export async function setDayLengthAction(sent: Unchecked<z.input<typeof setDayLength.input>>) {
  return runChange(setDayLength, sent);
}

export async function setCycleAction(sent: Unchecked<z.input<typeof setSchoolCycle.input>>) {
  return runChange(setSchoolCycle, sent);
}

export async function makeNextYearAction(sent: Unchecked<z.input<typeof makeNextYear.input>>) {
  return runChange(makeNextYear, sent);
}

export async function startYearAction(schoolId: Unchecked<string>) {
  return runChange(startSchoolYear, { schoolId });
}

export async function openYearAction(yearId: Unchecked<string>) {
  return runChange(openSchoolYear, { yearId });
}

export async function closeYearAction(yearId: Unchecked<string>) {
  return runChange(closeSchoolYear, { yearId });
}

export async function dropDraftAction(yearId: Unchecked<string>) {
  return runChange(dropDraftYear, { yearId });
}
