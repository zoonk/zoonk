import { type BrandOpeningSummary } from "@zoonk/core/brands/openings/contract";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";

/** A company's open jobs, each with where it is and its team. */
export function JobRows({ home, jobs }: { home: string; jobs: readonly BrandOpeningSummary[] }) {
  return (
    <ListGroup as="ul" className="max-w-form">
      {jobs.map(({ id, place, slug, team, title }) => (
        <li key={id}>
          <ListRowLink href={`${home}/jobs/${slug}`}>
            <ListRowContent className="py-3">
              <ListRowTitle>{title}</ListRowTitle>
              {place && <ListRowDescription>{place}</ListRowDescription>}
            </ListRowContent>
            {team && <ListRowTrailing className="font-sans">{team}</ListRowTrailing>}
          </ListRowLink>
        </li>
      ))}
    </ListGroup>
  );
}
