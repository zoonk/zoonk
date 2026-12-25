import "server-only";
import { type LibraryIdentityCandidate } from "@zoonk/ai/tasks/identity/library-identity-subject";
import { db, sql } from "@zoonk/db";
import { buildSkillIdentityKey, scopeIdentityKey } from "@zoonk/utils/identity-key";
import { contentIdentityKey, getContentCountryScope } from "../../content-country";
import { INSTRUMENT_IDENTITY_PREFIX } from "../../instruments/contract";
import { getPrivateReaderId, toPrivateTo } from "../../private-to";
import { findSurvivingSkill } from "../../skills/_utils/find-surviving-skill";
import { listChaptersCourses } from "../_utils/candidate-courses";
import { type IdentityKindSearch, type SkillIdentityRequest } from "../_utils/identity-requests";
import { SKILL_DOCUMENT } from "../_utils/search-documents";
import { type TextSearch, findRankedIds } from "../_utils/text-search-sql";

function getSkillReaderId({ ownerId = null, teamId }: SkillIdentityRequest): string | null {
  return getPrivateReaderId({ ownerId, teamId });
}

async function findExactSkill({
  identityKey,
  request,
}: {
  identityKey: string;
  request: SkillIdentityRequest;
}): Promise<string | null> {
  const skill = await db.query.skills.findFirst({
    columns: { id: true },
    where: { identityKey, language: request.language },
  });

  if (!skill) {
    return null;
  }

  const survivor = await findSurvivingSkill(skill.id);

  if (
    !survivor ||
    getPrivateReaderId(toPrivateTo(survivor.skill)) !== getSkillReaderId(request) ||
    survivor.skill.audience !== (request.audience ?? null) ||
    survivor.skill.country !== getContentCountryScope(request)
  ) {
    return null;
  }

  return survivor.skill.id;
}

async function findSkillCandidateIds({
  request,
  search,
}: {
  request: SkillIdentityRequest;
  search: TextSearch;
}): Promise<string[]> {
  return findRankedIds({
    document: SKILL_DOCUMENT,
    filters: sql`s.language = ${request.language}
      AND s.audience IS NOT DISTINCT FROM ${request.audience ?? null}::"ContentAudience"
      AND s.country IS NOT DISTINCT FROM ${getContentCountryScope(request)}
      AND s.target_language IS NOT DISTINCT FROM ${request.targetLanguage}
      AND s.merged_into_id IS NULL
      AND NOT starts_with(s.identity_key, ${INSTRUMENT_IDENTITY_PREFIX})
      AND s.visibility = 'public'`,
    search,
  });
}

export async function loadSkillCandidates(
  ids: readonly string[],
): Promise<LibraryIdentityCandidate[]> {
  const skills = await db.query.skills.findMany({
    where: { id: { in: [...ids] } },
    with: {
      chapters: {
        columns: {},
        orderBy: { createdAt: "asc" },
        with: {
          chapter: {
            columns: {},
            with: {
              courses: {
                columns: {},
                orderBy: { createdAt: "asc" },
                with: { course: { columns: { title: true } } },
              },
              homeCourse: { columns: { title: true } },
            },
          },
        },
      },
    },
  });

  return skills.map((skill) => ({
    id: skill.id,
    item: {
      courses: listChaptersCourses(skill),
      description: skill.description,
      targetLanguage: skill.targetLanguage,
      title: skill.name,
    },
  }));
}

export function getSkillIdentitySearch(request: SkillIdentityRequest): IdentityKindSearch {
  const identityKey = scopeIdentityKey({
    key: contentIdentityKey({
      audience: request.audience,
      country: getContentCountryScope(request),
      key: buildSkillIdentityKey(request),
    }),
    ownerId: getSkillReaderId(request),
  });

  return {
    aiSubject: {
      goal: request.goal,
      item: {
        courses: request.course ? [request.course] : [],
        description: request.description,
        targetLanguage: request.targetLanguage,
        title: request.name,
      },
      kind: "skill",
      language: request.language,
    },
    baseTerms: [request.name],
    findCandidateIds: (search) => findSkillCandidateIds({ request, search }),
    findExact: () => findExactSkill({ identityKey, request }),
    identityKey,
  };
}
