import { type PersonSummary } from "@zoonk/core/people/public/contract";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { VerifiedMark } from "@zoonk/learner-web/profile/verified-mark";
import { PersonPhoto } from "@zoonk/ui/patterns/person-page/person-photo";
import { useExtracted } from "next-intl";
import { PersonAnchor } from "./person-anchor";

function PersonOnPage({
  person: { isVerified, name, now, photoUrl, username },
}: {
  person: PersonSummary;
}) {
  return (
    <PersonAnchor className="flex items-center gap-3.5 hover:no-underline" username={username}>
      <PersonPhoto className="size-11" name={name} photo={photoUrl} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 text-[0.9375rem] leading-snug font-semibold tracking-tight wrap-anywhere">
            {name}
          </span>
          {isVerified && <VerifiedMark className="size-4" />}
        </span>
        {now && (
          <span className="text-muted-foreground text-compact wrap-anywhere">{now.title}</span>
        )}
      </span>
    </PersonAnchor>
  );
}

/** Who the company's own page names, as visitors see them: a title only once the team confirmed it. */
export function PeopleOnPage({ people }: { people: readonly PersonSummary[] }) {
  const t = useExtracted();

  return (
    people.length > 0 && (
      <PageSection className="gap-5">
        <PageSectionTitle>
          {t({
            description: "On a company's list, over the people its public page shows work there.",
            message: "On your page",
          })}
        </PageSectionTitle>
        <ul className="max-w-form grid gap-x-10 gap-y-5 sm:grid-cols-2">
          {people.map((person) => (
            <li key={person.username}>
              <PersonOnPage person={person} />
            </li>
          ))}
        </ul>
      </PageSection>
    )
  );
}
