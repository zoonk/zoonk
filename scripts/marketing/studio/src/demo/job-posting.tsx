"use client";

import { type BrandOpeningView } from "@zoonk/core/brands/openings/contract";
import { JobFacts } from "@zoonk/learner-web/company/job-facts";
import { JobSections } from "@zoonk/learner-web/company/job-sections";
import { ProfileHeader } from "@zoonk/learner-web/profile/profile-header";
import { type ReactNode } from "react";

type Ask = { isKnown?: boolean; lessons: number; text: string };

/** A company's job as its page draws it: what it is, the work, then what they ask for. */
export function JobPosting({
  asks,
  does,
  mark,
  title,
  ...facts
}: { asks: readonly Ask[]; does: readonly string[]; mark?: ReactNode; title: string } & Pick<
  BrandOpeningView,
  "employment" | "pay" | "workMode"
>) {
  const known = new Set(asks.flatMap(({ isKnown, text }) => (isKnown ? [text] : [])));

  const job: BrandOpeningView = {
    ...facts,
    applyUrl: "#",
    asks: [],
    closesOn: null,
    id: "job",
    isOpen: true,
    isPaidByCompany: true,
    isSharedWithCompany: true,
    language: null,
    place: null,
    places: [],
    postedOn: null,
    sections: [
      {
        kind: "does",
        lines: does.map((text) => ({ id: text, isListItem: true, lessons: 0, text })),
      },
      {
        kind: "asks",
        lines: asks.map(({ lessons, text }) => ({ id: text, isListItem: true, lessons, text })),
      },
    ],
    slug: "job",
    team: null,
    title,
    writtenIn: null,
  };

  return (
    <>
      <ProfileHeader facts={<JobFacts job={job} />} mark={mark} name={title} />
      <JobSections known={known} language={null} sections={job.sections} />
    </>
  );
}
