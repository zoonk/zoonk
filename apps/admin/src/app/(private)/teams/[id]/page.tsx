import {
  AdminDetailBody,
  AdminDetailColumns,
  AdminDetailHeader,
  AdminDetailHeaderSkeleton,
  AdminDetailPage,
} from "@/components/admin-detail";
import { AdminSectionSkeleton } from "@/components/admin-section";
import { AdminRecordTabs, readAdminTab } from "@/components/admin-tabs";
import { ContractContact } from "@/components/contracts/contract-facts";
import { ContractHistory } from "@/components/contracts/contract-history";
import { getTeam, getTeamRequest } from "@/data/teams/teams";
import { countryName } from "@/lib/country-name";
import { formatCount } from "@/lib/format";
import { readQueryParam } from "@/lib/query-param";
import { type Contract, isAhead } from "@zoonk/core/contracts/contract";
import { type TeamsCustomerDetail } from "@zoonk/core/teams/staff/get-teams-customer";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AddTeamButton } from "../add-team";
import { PEOPLE } from "../team-words";
import { toDraft, toFacts } from "./plan-draft";
import { PlanButton, PlanSheet } from "./plan-sheet";
import { RequestSection, TeamContract } from "./team-contract";
import { TeamMenu } from "./team-menu";
import { TeamUse } from "./team-use";

export const metadata: Metadata = { title: "Team" };

const PARENTS = [{ href: "/teams", label: "Teams" }];

const TABS = [
  { label: "Contract", value: "contract" as const },
  { label: "Use and cost", value: "use" as const },
  { label: "History", value: "history" as const },
];

function findRunning({ contracts, currentId, today }: TeamsCustomerDetail) {
  const current = contracts.find(({ id }) => id === currentId);

  if (!current?.endsOn || !isAhead(current)) {
    return null;
  }

  const agreed = toIsoDay(current.endsOn);
  const stop = current.stopsOn && toIsoDay(current.stopsOn);

  // One that went on past the last day that was agreed has only today or later, until it stops.
  return { id: current.id, latestEnd: stop ?? (agreed >= today ? agreed : null) };
}

function findRequest({ contracts }: TeamsCustomerDetail) {
  return contracts.find(({ state }) => state === "asked")?.id ?? null;
}

function TeamHeader({ customer }: { customer: TeamsCustomerDetail }) {
  const { ceiling, company, learned, people, today } = customer;
  const running = findRunning(customer);

  return (
    <AdminDetailHeader
      actions={<PlanButton hasPlan={running !== null} isMain={running === null} />}
      facts={[
        countryName(company.country),
        formatCount(people, "person", "people"),
        `${learned.toLocaleString("en")} learned in the last 30 days`,
      ]}
      mark={
        <CompanyMark
          className="size-9"
          color={company.color}
          logo={company.logo}
          name={company.name}
        />
      }
      menu={
        <TeamMenu
          companyId={company.id}
          hasCeiling={ceiling !== null}
          name={company.name}
          requestId={findRequest(customer)}
          running={running}
          today={today}
        />
      }
      parents={PARENTS}
      title={company.name}
    />
  );
}

function RequestPage({ request }: { request: Contract }) {
  const name = request.askedFor?.split("\n")[0] ?? request.contactName ?? "Someone";

  return (
    <>
      <AdminDetailHeader
        actions={
          <AddTeamButton
            request={{
              email: request.contactEmail,
              id: request.id,
              name,
              person: request.contactName,
            }}
          />
        }
        facts={["Asked to talk", "Not here yet"]}
        menu={
          <TeamMenu
            companyId={null}
            hasCeiling={false}
            name={name}
            requestId={request.id}
            running={null}
            today={toIsoDay(request.createdAt)}
          />
        }
        parents={PARENTS}
        title={name}
      />
      <AdminDetailBody>
        <AdminDetailColumns
          aside={<ContractContact contractId={request.id} facts={toFacts(request)} />}
        >
          <RequestSection request={request} />
        </AdminDetailColumns>
      </AdminDetailBody>
    </>
  );
}

function TeamTab({ customer, tab }: { customer: TeamsCustomerDetail; tab: string | undefined }) {
  if (tab === "use") {
    return <TeamUse months={customer.months} />;
  }

  return tab === "history" ? (
    <ContractHistory contracts={customer.contracts} names={customer.names} people={PEOPLE} />
  ) : (
    <TeamContract customer={customer} />
  );
}

async function TeamDetail({ params, searchParams }: PageProps<"/teams/[id]">) {
  const [{ id }, { give, tab: requestedTab }] = await Promise.all([params, searchParams]);
  const customer = await getTeam(id);

  if (!customer) {
    const found = await getTeamRequest(id);

    if (found.status === "opened") {
      redirect(`/teams/${found.organizationId}`);
    }

    return found.status === "ready" ? <RequestPage request={found.request} /> : notFound();
  }

  const tab = readAdminTab({ tabs: TABS, value: requestedTab });

  return (
    <PlanSheet
      companyId={id}
      draft={toDraft(customer)}
      hasPlan={findRunning(customer) !== null}
      name={customer.company.name}
      requestId={findRequest(customer)}
      running={customer.plans}
      startsOpen={readQueryParam(give) !== undefined}
    >
      <TeamHeader customer={customer} />
      <AdminDetailBody>
        <AdminRecordTabs
          current={tab}
          label={customer.company.name}
          path={`/teams/${id}`}
          tabs={TABS}
        />
        <TeamTab customer={customer} tab={tab} />
      </AdminDetailBody>
    </PlanSheet>
  );
}

export default function TeamPage(props: PageProps<"/teams/[id]">) {
  return (
    <AdminDetailPage>
      <Suspense
        fallback={
          <>
            <AdminDetailHeaderSkeleton actions="buttons" parents={PARENTS} />
            <AdminDetailBody>
              <AdminSectionSkeleton rows={6} />
              <AdminSectionSkeleton />
            </AdminDetailBody>
          </>
        }
      >
        <TeamDetail {...props} />
      </Suspense>
    </AdminDetailPage>
  );
}
