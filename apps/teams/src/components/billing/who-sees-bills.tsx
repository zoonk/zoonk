import { PersonLink } from "@/components/results/person-link";
import { runsCompany } from "@/lib/places";
import { getOwners } from "@/lib/reads";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { getExtracted } from "next-intl/server";

/** For whoever works there and doesn't own the company: whom to ask about what it pays. */
export async function WhoSeesBills({ company }: { company: MyCompany }) {
  const [t, owners] = await Promise.all([getExtracted(), getOwners(company.address)]);

  return (
    <div className="flex flex-col gap-6">
      <p>
        {t({
          description:
            "On a company's Plan and bills page, for somebody who works there and isn't its owner. The names of whoever to ask are under it.",
          message:
            "{count, plural, one {Only the owner sees what your company pays. Ask them:} other {Only the owners see what your company pays. Ask one of them:}}",
          values: { count: owners.length },
        })}
      </p>
      <ListGroup>
        {owners.map((owner) =>
          runsCompany(company) ? (
            <PersonLink company={company.address} key={owner.id} person={owner} />
          ) : (
            <ListRow key={owner.id}>
              <ListRowLeading>
                <PersonAvatar person={owner} />
              </ListRowLeading>
              <ListRowContent>
                <ListRowTitle>{owner.name}</ListRowTitle>
              </ListRowContent>
            </ListRow>
          ),
        )}
      </ListGroup>
    </div>
  );
}
