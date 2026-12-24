import { type SchoolCapability } from "../access/define-school-capability";
import { addSchoolDays, removeSchoolDays, setHolidayDate } from "./change-days";
import { setDayLength, setSchoolCycle, setYearDates, splitYear } from "./change-year";
import { makeNextYear, seeNextYear } from "./next-year";
import { closeSchoolYear, dropDraftYear, openSchoolYear } from "./open-and-close";
import { listSchoolYears, seeSchoolYear } from "./see-school-year";

export const YEAR_CAPABILITIES: readonly SchoolCapability[] = [
  addSchoolDays,
  closeSchoolYear,
  dropDraftYear,
  listSchoolYears,
  makeNextYear,
  openSchoolYear,
  removeSchoolDays,
  seeNextYear,
  seeSchoolYear,
  setDayLength,
  setHolidayDate,
  setSchoolCycle,
  setYearDates,
  splitYear,
];
