import { type TeamsColumn, type TeamsCompanyModel } from "@zoonk/db/teams-models";
import { type CompanySees } from "../what-company-sees";
import { COMPANY_COLUMNS } from "./company-columns";
import { PEOPLE_COLUMNS } from "./people-columns";

export type ColumnsOf<Model extends TeamsCompanyModel> = {
  readonly [Name in Model]: Readonly<Record<TeamsColumn<Name>, CompanySees | "internal">>;
};

/**
 * What each column of a company's tables shows it about one person, as a line of what every page promises.
 * `internal` is what the company wrote itself, or what only our server needs. A new column or table doesn't
 * compile until somebody says which it is.
 */
export const TEAMS_COLUMNS: ColumnsOf<TeamsCompanyModel> = {
  ...COMPANY_COLUMNS,
  ...PEOPLE_COLUMNS,
};
