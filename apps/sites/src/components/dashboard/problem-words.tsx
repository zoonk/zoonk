import { type ProblemWords } from "@zoonk/core/brands/problems/get-brand-problem";
import { ListPages } from "@zoonk/dashboard/page/list-pages";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";

/** What people wrote, each opening who wrote it. */
export function ProblemWordsList({
  page,
  pages,
  problemId,
  words,
}: {
  page: number;
  pages: number;
  problemId: string;
  words: ProblemWords[];
}) {
  const t = useExtracted();

  if (words.length === 0) {
    return null;
  }

  const title = t("In their words");

  return (
    <PageSection className="mt-2">
      <PageSectionTitle>{title}</PageSectionTitle>
      <ListGroup>
        {words.map(({ id, person, words: written }) => (
          <ListRowLink href={`/dashboard/people/${person.id}`} key={id}>
            <ListRowLeading>
              <PersonAvatar person={person} size="default" />
            </ListRowLeading>
            <ListRowContent className="py-2.5">
              <ListRowTitle className="line-clamp-4 whitespace-pre-line">{written}</ListRowTitle>
              <ListRowDescription>{person.name}</ListRowDescription>
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
      <ListPages
        label={title}
        page={page}
        pages={pages}
        toHref={(number) => `/dashboard/problems/${problemId}?page=${number}`}
      />
    </PageSection>
  );
}
