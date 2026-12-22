import { type CompanyJob } from "@zoonk/core/brands/openings/list-company-jobs";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useExtracted } from "next-intl";

function JobState({ job: { isOpen, preparing } }: { job: CompanyJob }) {
  const t = useExtracted();

  if (!isOpen) {
    return (
      <ListRowTrailing className="font-sans">
        {t({ description: "A job that no longer takes applications.", message: "Closed" })}
      </ListRowTrailing>
    );
  }

  return (
    preparing > 0 && (
      <ListRowTrailing>
        {t({
          description: "How many people are getting ready for a job.",
          message: "{count, plural, one {# preparing} other {# preparing}}",
          values: { count: preparing },
        })}
      </ListRowTrailing>
    )
  );
}

export function JobRows({ jobs }: { jobs: CompanyJob[] }) {
  return (
    <ListGroup>
      {jobs.map((job) => (
        <ListRowLink href={`/dashboard/jobs/${job.id}`} key={job.id}>
          <ListRowContent>
            <ListRowTitle>{job.title}</ListRowTitle>
            {job.place && <ListRowDescription>{job.place}</ListRowDescription>}
          </ListRowContent>
          <JobState job={job} />
        </ListRowLink>
      ))}
    </ListGroup>
  );
}
