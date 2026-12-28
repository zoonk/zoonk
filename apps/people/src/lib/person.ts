import { type SupportedLocale } from "@zoonk/utils/locale";

export type InterestKind = "do" | "listen" | "play" | "read" | "use" | "watch";

export type Role = {
  endedYear: number | null;
  id: string;
  /** The company said this person had this title in these years. */
  isConfirmed: boolean;
  isCurrent: boolean;
  kind: "school" | "work";
  line: string | null;
  /** `logo` only once a work email or the company proved the job. */
  place: { logo: string | null; name: string };
  projectIds: readonly string[];
  startedYear: number | null;
  title: string;
};

export type Project = {
  about: string | null;
  id: string;
  imageUrl: string | null;
  line: string | null;
  title: string;
  url: string | null;
};

export type Skill = {
  /** `YYYY-MM-DD`, when they finished its lessons here. */
  completedOn: string | null;
  id: string;
  lessons: number | null;
  /** A language's, such as `B2`. */
  level: string | null;
  name: string;
  projectIds: readonly string[];
  roleIds: readonly string[];
  /** `YYYY-MM-DD`, when they passed its test. */
  testedOn: string | null;
};

export type Interest = { id: string; kind: InterestKind; line: string | null; title: string };

/** What someone chose to show, and nothing else. */
export type PublicPerson = {
  /** An email address or a web address. */
  contact: string | null;
  /** The one address their page has: their own domain, or `name.zoonk.me`. */
  host: string;
  interests: readonly Interest[];
  isSearchable: boolean;
  language: SupportedLocale;
  line: string | null;
  links: readonly string[];
  name: string;
  photo: string | null;
  place: string | null;
  projects: readonly Project[];
  roles: readonly Role[];
  skills: readonly Skill[];
};
