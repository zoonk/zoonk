/** How long each thing on someone's page may be, in characters. */
export const PAGE_TEXT_LIMITS = {
  about: 2000,
  contact: 320,
  interest: 100,
  interestLine: 100,
  line: 160,
  place: 80,
  placeName: 120,
  projectLine: 200,
  projectTitle: 100,
  roleLine: 400,
  roleTitle: 100,
  skill: 80,
  url: 500,
} as const;

/** How many of each someone may have on their page. */
export const PAGE_ROW_LIMITS = {
  interests: 100,
  links: 12,
  projects: 50,
  roles: 50,
  skills: 100,
} as const;

/** How many of a job's projects show their pictures under it. */
export const ROLE_PROJECTS = 3;
