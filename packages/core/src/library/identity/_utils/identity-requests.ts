import { type LibraryIdentitySubject } from "@zoonk/ai/tasks/identity/library-identity-subject";
import { type ImageCanvas } from "@zoonk/ai/tasks/images/image-style";
import { type ContentAudience, type CourseLevel } from "@zoonk/db";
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
  kind: "course";
  targetLanguage: string | null;
  title: string;
};

export type IdentityCourse = { id: string; title: string };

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
};

export type SourceIdentityRequest = IdentityRequestBase & {
  kind: "source";
  url: string | null;
  contentHash: string | null;
  title: string;
  publisher: string | null;
};

export type ImageIdentityRequest = IdentityRequestBase & {
  kind: "image";
  canvas: ImageCanvas;
  prompt: string;
  hasLabels: boolean;
  textAllowed: boolean;
};

/** A public topic map: only the title and scope the request reader wrote, never anyone's words. */
export type MindMapIdentityRequest = {
  kind: "mindMap";
  language: string;
  ownerId?: null;
  scope: string;
  title: string;
};

export type LibraryIdentityRequest =
  | ChapterIdentityRequest
  | MindMapIdentityRequest
  | CourseIdentityRequest
  | ImageIdentityRequest
  | LessonIdentityRequest
  | SkillIdentityRequest
  | SourceIdentityRequest;

export type IdentityKindSearch = {
  identityKey: string;
  baseTerms: string[];
  aiSubject: LibraryIdentitySubject;
  findExact: () => Promise<string | null>;
  findCandidateIds: (search: TextSearch) => Promise<string[]>;
};
