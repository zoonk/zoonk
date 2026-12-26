import { PersonLink } from "@/components/results/person-link";
import { getRolePeople } from "@/lib/reads";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { getExtracted } from "next-intl/server";

/** For whoever runs training and doesn't own the company: whom to ask about what it pays. */
export async function WhoSeesBills({ company }: { company: string }) {
  const [t, owners] = await Promise.all([getExtracted(), getRolePeople(company, "owns")]);

  return (
    <div className="flex flex-col gap-6">
      <p>
        {t({
          description:
            "On a company's Plan and bills page, for somebody who runs its training. The names of whoever sees them are under it.",
          message:
            "{count, plural, one {Only the owner sees what your company pays.} other {Only the owners see what your company pays.}}",
          values: { count: owners.length },
        })}
      </p>
      <ListGroup>
        {owners.map((owner) => (
          <PersonLink company={company} key={owner.id} person={owner} />
        ))}
      </ListGroup>
    </div>
  );
}
