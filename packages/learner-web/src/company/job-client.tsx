"use client";

import {
  type BrandOpeningPlace,
  type BrandOpeningView,
} from "@zoonk/core/brands/openings/contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useLearnerSite } from "../components/learn/learner-site";
import { ProfileHeader } from "../profile/profile-header";
import { COMPANY_BAR_CLASS, CompanyMain } from "./company-main";
import { JobFacts } from "./job-facts";
import { ClosedJobNote, JobNote, OpenJobsLink, PrepareAction, useStartPlan } from "./job-plan";
import { JobSections } from "./job-sections";
import { useKnownLines } from "./use-known-lines";

/** One place for each opening of the job, over the button that needs one. */
function PlacesMenu({
  places,
  render,
  toItem,
  trigger,
}: {
  places: readonly BrandOpeningPlace[];
  render: React.ReactElement;
  toItem: (place: BrandOpeningPlace) => React.ComponentProps<typeof DropdownMenuItem>;
  trigger: React.ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={render}>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top">
        {places.map((place) => (
          <DropdownMenuItem key={place.slug} {...toItem(place)}>
            {place.place}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ApplyAction({ places }: { places: readonly BrandOpeningPlace[] }) {
  const t = useExtracted();

  const words = t({
    description: "[job] The button that opens a company's own page to apply for a job.",
    id: "applyForJob",
    message: "Apply",
  });

  const className = buttonVariants({ className: "shrink-0", size: "lg", variant: "outline" });
  const [only, ...others] = places;

  return only && others.length === 0 ? (
    <a className={className} href={only.applyUrl} rel="noopener">
      {words}
    </a>
  ) : (
    <PlacesMenu
      places={places}
      render={<Button className="shrink-0" size="lg" variant="outline" />}
      toItem={({ applyUrl }) => ({
        // oxlint-disable-next-line jsx-a11y/anchor-has-content -- The menu item gives it its words.
        render: <a href={applyUrl} rel="noopener" />,
      })}
      trigger={words}
    />
  );
}

/** Whose job it is, where no company's own site says so around it. */
function JobCompanyMark() {
  const { company } = useLearnerSite();

  return (
    company && (
      <CompanyMark
        className="size-11 sm:size-14"
        color={company.color}
        logo={company.logo}
        name={company.name}
      />
    )
  );
}

/** One of a company's jobs, the same on its own site and on zoonk.com: apply, or get ready for it. */
export function JobClient({
  companySlug,
  isInApp = false,
  job,
  jobsHref,
  people,
  upgradeHref,
}: {
  companySlug: string;
  /** In the app's frame, whose bar over it already leads back. */
  isInApp?: boolean;
  job: BrandOpeningView;
  /** The company's other open jobs, or null when it has none. */
  jobsHref: string | null;
  /** Who does it there now, under what it asks for. */
  people?: React.ReactNode;
  /** Where to subscribe when the company doesn't pay for this. */
  upgradeHref: string;
}) {
  const t = useExtracted();
  const { company } = useLearnerSite();
  const { busy, start, stop } = useStartPlan({ companySlug, jobSlug: job.slug });
  /** The opening in the place someone picked, for a job in several: another try is for the same one. */
  const [picked, setPicked] = useState(job.slug);
  const known = useKnownLines(job.id);
  const isOpen = job.isOpen && stop?.kind !== "closed";
  const hasOtherJobs = stop?.kind === "closed" ? stop.hasOpenJobs : true;

  const ready = t({
    description: "The button on a company's job that makes a short plan to get ready for it.",
    message: "Get ready",
  });

  const actions = isOpen ? (
    <>
      <ApplyAction places={job.places} />
      {job.places.length > 1 && !busy && !stop ? (
        <PlacesMenu
          places={job.places}
          render={<Button className="grow lg:grow-0" size="lg" />}
          toItem={({ slug }) => ({
            onClick: () => {
              setPicked(slug);
              start(slug);
            },
          })}
          trigger={ready}
        />
      ) : (
        <PrepareAction
          busy={busy}
          onPrepare={() => start(picked)}
          stop={stop}
          upgradeHref={upgradeHref}
        >
          {ready}
        </PrepareAction>
      )}
    </>
  ) : (
    jobsHref && hasOtherJobs && <OpenJobsLink href={jobsHref} />
  );

  return (
    <CompanyMain
      bar={
        actions && (
          <BottomBar
            className={isInApp ? undefined : COMPANY_BAR_CLASS}
            note={isOpen && <JobNote companyName={company?.name ?? ""} job={job} stop={stop} />}
          >
            <BottomBarActions>{actions}</BottomBarActions>
          </BottomBar>
        )
      }
      className={cn("flex flex-col gap-8 lg:gap-10", !isInApp && "pt-3 lg:pt-6")}
      isInApp={isInApp}
    >
      <ProfileHeader
        facts={<JobFacts job={job} />}
        mark={isInApp && <JobCompanyMark />}
        name={job.title}
      />
      {!isOpen && <ClosedJobNote />}
      <JobSections known={known} language={job.language} sections={job.sections} />
      {people}
    </CompanyMain>
  );
}
