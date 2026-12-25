import { type TeamsColumn, type TeamsCompanyTable } from "@zoonk/db/teams-tables";
import { type CompanySees } from "../what-company-sees";
import { COMPANY_COLUMNS } from "./company-columns";
import { PEOPLE_COLUMNS } from "./people-columns";

export type ColumnsOf<Table extends TeamsCompanyTable> = {
  readonly [Name in Table]: Readonly<Record<TeamsColumn<Name>, CompanySees | "internal">>;
};

/**
 * What each column shows a company about one person, as a line of what every page promises. `internal` is
 * what the company wrote itself, or what only our server needs. A new column or table doesn't compile until
 * somebody says which it is.
 */
export const TEAMS_COLUMNS: ColumnsOf<TeamsCompanyTable> = {
  ...COMPANY_COLUMNS,
  ...PEOPLE_COLUMNS,
};
