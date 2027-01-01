import { getPersonPath } from "@/lib/lead-paths";
import { runsCompany } from "@/lib/places";
import { getOwners } from "@/lib/reads";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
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
        {owners.map((owner) => (
          <PictureRow
            art={<PersonFace isNamed person={owner} size="100cqw" />}
            key={owner.id}
            open={
              runsCompany(company) ? { href: getPersonPath(company.address, owner.id) } : undefined
            }
            title={owner.name}
          />
        ))}
      </ListGroup>
    </div>
  );
}
