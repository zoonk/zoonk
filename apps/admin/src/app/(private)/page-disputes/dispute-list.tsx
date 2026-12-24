import { AdminSectionEmpty, AdminSectionSkeleton } from "@/components/admin-section";
import { CompanyLogo } from "@/components/company-logo";
import { listPageDisputes } from "@/data/companies/list-companies";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatCount, formatDate } from "@/lib/format";
import { type ClaimDispute } from "@zoonk/core/brands/pages/claim-disputes";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { SettleButton } from "./settle-button";

const PROOF = {
  dns: "Proved by DNS",
  email: "Proved by email",
  file: "Proved by a file on the site",
  link: "Linked with its website",
  tag: "Proved by a tag on the site",
} as const;

function Person({
  action,
  email,
  facts,
  standing,
}: {
  action: React.ReactNode;
  email: string;
  facts: (string | null)[];
  standing: string;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3">
      <div className="min-w-0 basis-72">
        <span className="text-muted-foreground block text-xs">{standing}</span>
        <a
          className="hit-area relative font-medium wrap-anywhere underline-offset-3 hover:underline"
          href={`mailto:${email}`}
        >
          {email}
        </a>
        <span className="text-muted-foreground block text-xs">
          <FactSegments facts={facts} />
        </span>
      </div>
      {action}
    </li>
  );
}

function Dispute({ dispute, timeZone }: { dispute: ClaimDispute; timeZone: string }) {
  const { company, createdAt, id, proof, user } = dispute;
  const website = company.domain ?? company.slug;
  const [holder] = company.members.toSorted((one, two) => rank(one.role) - rank(two.role));
  const teammates = company.members.length - 1;

  return (
    <section className="flex flex-col gap-1">
      <div className="flex items-center gap-3">
        <CompanyLogo logo={company.logo} name={company.name} />
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">
            <a
              className="hit-area relative underline-offset-3 hover:underline"
              href={company.url}
              rel="noreferrer"
              target="_blank"
            >
              {website}
            </a>
          </h2>
          <p className="text-muted-foreground text-xs">
            <FactSegments
              facts={[
                company.subscribed ? "Subscribed" : "Free",
                company.namedLearners > 0
                  ? `Sees ${formatCount(company.namedLearners, "learner's name", "learners' names")}`
                  : null,
              ]}
            />
          </p>
        </div>
      </div>

      <ul className="divide-y text-sm">
        <Person
          action={
            <SettleButton
              consequence={`Nothing changes. We tell ${user.email} that the page stays as it is.`}
              disputeId={id}
              outcome="kept"
              title={`Keep ${website}'s page as it is?`}
            />
          }
          email={holder?.user.email ?? "Nobody"}
          facts={[
            company.claimProof && PROOF[company.claimProof],
            formatDate(company.claimedAt, { timeZone }),
            teammates > 0 ? formatCount(teammates, "teammate") : null,
          ]}
          standing="Runs it now"
        />
        <Person
          action={
            <SettleButton
              consequence={`${
                company.members.length > 1
                  ? `${user.email} becomes its only owner. The ${company.members.length} people on its team lose access, and we tell everyone.`
                  : `${user.email} becomes its only owner. ${holder?.user.email ?? "The owner"} loses access, and we tell them both.`
              }${company.subscribed ? " Their plan ends now, with a last bill." : ""}`}
              disputeId={id}
              outcome="granted"
              title={`Give ${website}'s page to ${user.name}?`}
            />
          }
          email={user.email}
          facts={[PROOF[proof], formatDate(createdAt, { timeZone })]}
          standing="Asks for it"
        />
      </ul>
    </section>
  );
}

function rank(role: string) {
  return role === "owner" ? 0 : 1;
}

export async function DisputeList() {
  const [timeZone, disputes] = await Promise.all([getAdminTimeZone(), listPageDisputes()]);

  if (disputes.length === 0) {
    return <AdminSectionEmpty>Nobody disputes a company&apos;s page.</AdminSectionEmpty>;
  }

  return (
    <div className="flex max-w-2xl flex-col gap-10">
      {disputes.map((dispute) => (
        <Dispute dispute={dispute} key={dispute.id} timeZone={timeZone} />
      ))}
    </div>
  );
}

export function DisputeListSkeleton() {
  return <AdminSectionSkeleton description rows={2} />;
}
