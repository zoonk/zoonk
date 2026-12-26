import "server-only";
import { type CompanyProduct } from "../../companies/get-company-editor";
import { TEAMS_TOOLS } from "../../teams/ai/tools";
import {
  checkChanges,
  getChanges,
  listChanges,
  proposeChanges,
  undoChanges,
  withdrawChanges,
} from "./changes";
import { type BrandCapability } from "./define-capability";
import { describeChanges } from "./describe-changes";
import {
  prepareMonthlyLimit,
  preparePageAddress,
  preparePageLanguage,
  preparePayForApplicants,
} from "./prepared-actions";
import { getAcademyPage } from "./reads/academy";
import { getChapterMap } from "./reads/chapter-map";
import { getCompany, getPage } from "./reads/company";
import { listOpenings, listProducts, listSources } from "./reads/content";
import { getCourse, getLesson, listCourses } from "./reads/courses";
import { listLessonQuestions } from "./reads/lesson-parts";
import { getBill, getNumbers } from "./reads/numbers";
import { getPerson, listPeople } from "./reads/people";
import { getProblem, listProblems } from "./reads/problems";

/**
 * All a company's own AI can do. The brand API, the MCP tools and the CLI are made from it.
 *
 * Approving, subscribing, canceling, the card, the team, the domain and exporting people aren't
 * here, and never go here: a person does those, at the addresses `get_company` answers. The four
 * actions a tool prepares wait for the passkey of the person it belongs to.
 */
export const BRAND_CAPABILITIES = [
  getCompany,
  getPage,
  getAcademyPage,
  listProducts,
  listProblems,
  getProblem,
  listCourses,
  getCourse,
  getLesson,
  listLessonQuestions,
  getChapterMap,
  listSources,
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
  prepareMonthlyLimit,
  preparePayForApplicants,
  preparePageLanguage,
  preparePageAddress,
  ...TEAMS_TOOLS,
] as const;

/** What one kind of company's AI can do. */
export function listCapabilities(product: CompanyProduct): BrandCapability[] {
  const capabilities: readonly BrandCapability[] = BRAND_CAPABILITIES;

  return capabilities
    .filter(({ products }) => products.includes(product))
    .map((capability) => ({
      ...capability,
      description: (product === "teams" && capability.teamsDescription) || capability.description,
    }));
}
