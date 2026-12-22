import "server-only";
import {
  checkChanges,
  describeChanges,
  getChanges,
  listChanges,
  proposeChanges,
  undoChanges,
  withdrawChanges,
} from "./changes";
import { getCompany, getPage } from "./reads/company";
import { listDocuments, listOpenings, listProducts } from "./reads/content";
import { getCourse, getLesson, listCourses } from "./reads/courses";
import { getBill, getNumbers } from "./reads/numbers";
import { getPerson, listPeople } from "./reads/people";
import { getProblem, listProblems } from "./reads/problems";

/**
 * All a company's own AI can do. The brand API, the MCP tools and the CLI are made from it.
 *
 * Approving, paying, the team, the domain and exporting people aren't here, and never go here: a
 * person does those, at the addresses `get_company` answers.
 */
export const BRAND_CAPABILITIES = [
  getCompany,
  getPage,
  listProducts,
  listProblems,
  getProblem,
  listCourses,
  getCourse,
  getLesson,
  listDocuments,
  listOpenings,
  listPeople,
  getPerson,
  getNumbers,
  getBill,
  describeChanges,
  checkChanges,
  proposeChanges,
  listChanges,
  getChanges,
  undoChanges,
  withdrawChanges,
] as const;
