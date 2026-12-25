import { type LibraryIdentitySubject } from "@zoonk/ai/tasks/identity/library-identity-subject";
import { type ContentAudience, type CourseFormat, type CourseLevel } from "@zoonk/db";
import { type ContentOwner } from "../../_utils/content-organization";
import { type TextSearch } from "./text-search-sql";

type IdentityRequestBase = {
  audience?: ContentAudience | null;
  country?: string | null;
  language: string;
  /** Only the general part of the goal; personal details never reach shared content. */
  goal?: string | null;
  ownerId?: string | null;
};

export type CourseIdentityRequest = IdentityRequestBase & {
  format: CourseFormat;
  kind: "course";
  targetLanguage: string | null;
  title: string;
};

export type IdentityCourse = { contentOwner: ContentOwner; id: string; title: string };

export type ChapterIdentityRequest = IdentityRequestBase & {
  kind: "chapter";
  course: IdentityCourse;
  level: CourseLevel;
  targetLanguage: string | null;
  title: string;
  description: string;
  objectives: string[];
};

export type LessonIdentityRequest = IdentityRequestBase & {
  kind: "lesson";
  course: IdentityCourse | null;
  /** Whose a lesson with no course is, Zoonk's library's by default. Any other is its course's. */
  contentOwner?: ContentOwner;
  level: CourseLevel;
  targetLanguage: string | null;
  title: string;
  description: string;
  skills: { id: string; name: string }[];
  sharesSkills?: boolean;
  newSkills?: boolean;
};

export type SkillIdentityRequest = IdentityRequestBase & {
  kind: "skill";
  targetLanguage: string | null;
  name: string;
  description: string;
  course?: string | null;
  /** Set when only this company's team reads the skill. */
  teamId: string | null;
};

export type SourceIdentityRequest = IdentityRequestBase & {
  kind: "source";
  url: string | null;
  contentHash: string | null;
  title: string;
  publisher: string | null;
};

/** A public topic map: only the title and scope the request reader wrote, never anyone's words. */
export type MindMapIdentityRequest = {
  kind: "mindMap";
  language: string;
  ownerId?: null;
  scope: string;
  title: string;
};

/** A need customers bring to one company, in general words: never one person's. */
export type ProblemIdentityRequest = {
  kind: "problem";
  language: string;
  organizationId: string;
  ownerId?: null;
  summary: string;
  title: string;
};

export type LibraryIdentityRequest =
  | ChapterIdentityRequest
  | MindMapIdentityRequest
  | CourseIdentityRequest
  | LessonIdentityRequest
  | ProblemIdentityRequest
  | SkillIdentityRequest
  | SourceIdentityRequest;

export type IdentityKindSearch = {
  identityKey: string;
  baseTerms: string[];
  aiSubject: LibraryIdentitySubject;
  findExact: () => Promise<string | null>;
  findCandidateIds: (search: TextSearch) => Promise<string[]>;
};
