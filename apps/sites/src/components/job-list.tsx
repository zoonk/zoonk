import { type BrandOpeningSummary } from "@zoonk/core/brands/openings/contract";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";

export function JobList({ jobs }: { jobs: readonly BrandOpeningSummary[] }) {
  return (
    <ListGroup>
      {jobs.map((job) => (
        <ListRowLink href={`/jobs/${job.slug}`} key={job.id}>
          <ListRowContent className="py-3">
            <ListRowTitle>{job.title}</ListRowTitle>
            {job.place && <ListRowDescription>{job.place}</ListRowDescription>}
          </ListRowContent>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}
