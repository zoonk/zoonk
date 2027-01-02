import { getOwners } from "@/lib/reads";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { CoverFrame } from "@zoonk/learn/_components/cover-frame";
import { getFirstName } from "@zoonk/utils/first-name";
import { getExtracted, getFormatter } from "next-intl/server";

/** For whoever works there and doesn't own the company: whom to ask about what it pays. */
export async function WhoSeesBills({ company }: { company: MyCompany }) {
  const [t, format, owners] = await Promise.all([
    getExtracted(),
    getFormatter(),
    getOwners(company.address),
  ]);

  return (
    <CoverShelf>
      <CoverFrame
        line={t({
          description:
            "On a company's Plan and bills page, for somebody who works there and isn't its owner.",
          message: "Only an owner sees what your company pays.",
        })}
        subject={{
          drawing: <CoverFaces people={owners} />,
          ground: { company: company.color },
          kind: "drawing",
        }}
        title={t({
          description:
            "[owners] On a company's Plan and bills page, for somebody who can't see it. {names} are its owners, such as “Victor” or “Victor or Ana”.",
          message: "Ask {names}",
          values: {
            names: format.list(
              owners.map(({ name }) => getFirstName(name)),
              { type: "disjunction" },
            ),
          },
        })}
      />
    </CoverShelf>
  );
}
