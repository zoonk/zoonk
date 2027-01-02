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
import { getRequest, getSchool } from "@/data/schools/schools";
import { formatCount } from "@/lib/format";
import { readQueryParam } from "@/lib/query-param";
import { type Contract, isAhead } from "@zoonk/core/contracts/contract";
import { type SchoolCustomerDetail } from "@zoonk/core/schools/staff/get-customer";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AddSchoolButton } from "../add-school";
import { countryOf } from "../school-words";
import { ContentCosts } from "./content-use";
import { InviteSheet } from "./invite-sheet";
import { toDraft, toFacts, withProposal } from "./plan-draft";
import { PlanButton, PlanSheet } from "./plan-sheet";
import { RequestSection, SchoolContract } from "./school-contract";
import { SchoolHistory } from "./school-history";
import { SchoolLeaders } from "./school-leaders";
import { SchoolMenu } from "./school-menu";
import { SchoolPlaces } from "./school-places";
import { SchoolUse } from "./school-use";
import { TeacherAloneRequest } from "./teacher-alone-request";
import { WaitingAgreements, listWaiting } from "./waiting-agreements";
import { WaitingJoins } from "./waiting-joins";

export const metadata: Metadata = { title: "School" };

const PARENTS = [{ href: "/schools", label: "Schools" }];

const KIND_WORDS = { network: "Network", school: null, solo: "A teacher alone" } as const;

function getTabs({ school, schools }: SchoolCustomerDetail) {
  return [
    { label: "Contract", value: "contract" as const },
    ...(school.kind === "network"
      ? [{ count: schools.length, label: "Schools", value: "schools" as const }]
      : []),
    ...(school.kind === "solo" ? [] : [{ label: "Who runs it", value: "people" as const }]),
    { label: "Use", value: "use" as const },
    { label: "History", value: "history" as const },
  ];
}

function findAhead({ contracts, currentId }: SchoolCustomerDetail) {
  return contracts.find((contract) => contract.id === currentId && isAhead(contract)) ?? null;
}

/** The plan that can still be ended early, or taken back before it starts. */
function findRunning(customer: SchoolCustomerDetail) {
  const ahead = findAhead(customer);

  return ahead?.lastDays?.to
    ? { endsOn: toIsoDay(ahead.lastDays.to), id: ahead.id, isUpcoming: ahead.stage === "upcoming" }
    : null;
}

/** Its trial, which can be made longer until it has another plan. */
function findTrial({ contracts, plan }: SchoolCustomerDetail) {
  const trial = contracts.find(({ price, state }) => state === "agreed" && price === null);
  const other = contracts.some(({ price, state }) => state === "agreed" && price !== null);

  return trial?.stopsOn && !other && !plan?.isCard
    ? { endsOn: toIsoDay(trial.stopsOn), id: trial.id }
    : null;
}

function findRequest({ contracts }: SchoolCustomerDetail) {
  return contracts.find(({ state }) => state === "asked")?.id ?? null;
}

function SchoolHeader({ customer }: { customer: SchoolCustomerDetail }) {
  const { school, schools, students, today } = customer;
  const hasPlan = findAhead(customer) !== null;

  return (
    <AdminDetailHeader
      actions={
        <PlanButton hasPlan={hasPlan} isMain={!hasPlan && listWaiting(customer).length === 0} />
      }
      facts={[
        countryOf(school.place),
        KIND_WORDS[school.kind],
        school.kind === "network" && formatCount(schools.length, "school"),
        school.parent && `In ${school.parent.name}`,
        students !== null && formatCount(students, "student"),
      ]}
      mark={
        <CompanyMark
          className="size-9"
          color={school.color}
          logo={school.crestUrl}
          name={school.name}
        />
      }
      menu={
        <SchoolMenu
          name={school.name}
          requestId={findRequest(customer)}
          running={findRunning(customer)}
          schoolId={school.id}
          today={today}
          trial={findTrial(customer)}
        />
      }
      parents={PARENTS}
      title={school.name}
    />
  );
}

function SchoolTab({ customer, tab }: { customer: SchoolCustomerDetail; tab: string | undefined }) {
  if (tab === "schools") {
    return <SchoolPlaces customer={customer} />;
  }

  if (tab === "people") {
    return <SchoolLeaders customer={customer} />;
  }

  if (tab === "use") {
    return (
      <div className="flex flex-col gap-10">
        <Suspense fallback={<AdminSectionSkeleton />}>
          <SchoolUse id={customer.school.id} />
        </Suspense>
        <Suspense>
          <ContentCosts id={customer.school.id} />
        </Suspense>
      </div>
    );
  }

  return tab === "history" ? (
    <SchoolHistory customer={customer} />
  ) : (
    <SchoolContract customer={customer} />
  );
}

/** Somebody who asked to talk before they had a school here. */
function RequestPage({ request }: { request: Contract }) {
  const name = request.askedFor?.split("\n")[0] ?? request.contactName ?? "Someone";

  return (
    <>
      <AdminDetailHeader
        actions={<AddSchoolButton request={{ id: request.id, name }} />}
        facts={["Asked to talk", "Not here yet"]}
        menu={
          <SchoolMenu
            name={name}
            requestId={request.id}
            running={null}
            schoolId={null}
            today={toIsoDay(request.createdAt)}
            trial={null}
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

async function SchoolDetail({ params, searchParams }: PageProps<"/schools/[id]">) {
  const [{ id }, { give, tab: requestedTab }] = await Promise.all([params, searchParams]);
  const customer = await getSchool(id);

  if (!customer) {
    const found = await getRequest(id);

    // Our email's link names the request, which later becomes a school.
    if (found.status === "opened") {
      redirect(`/schools/${found.organizationId}${found.isWaiting ? "?give=1" : ""}`);
    }

    return found.status === "ready" ? <RequestPage request={found.request} /> : notFound();
  }

  const tabs = getTabs(customer);
  const tab = readAdminTab({ tabs, value: requestedTab });

  return (
    <PlanSheet
      draft={withProposal(toDraft(customer), readQueryParam(give))}
      family={customer.family}
      hasPlan={findAhead(customer) !== null}
      name={customer.school.name}
      places={customer.schools}
      requestId={findRequest(customer)}
      running={customer.plans}
      schoolId={id}
      startsOpen={give !== undefined}
      // With its plan, all it lacks is somebody in it.
      thenOpen={customer.leaders.length === 0 ? `/schools/${id}?tab=people` : null}
    >
      <SchoolHeader customer={customer} />
      <InviteSheet school={customer.school}>
        <AdminDetailBody>
          <WaitingJoins customer={customer} />
          <WaitingAgreements customer={customer} />
          <TeacherAloneRequest customer={customer} />
          <AdminRecordTabs
            current={tab}
            label={customer.school.name}
            path={`/schools/${id}`}
            tabs={tabs}
          />
          <SchoolTab customer={customer} tab={tab} />
        </AdminDetailBody>
      </InviteSheet>
    </PlanSheet>
  );
}

export default function SchoolPage(props: PageProps<"/schools/[id]">) {
  return (
    <AdminDetailPage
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
      <SchoolDetail {...props} />
    </AdminDetailPage>
  );
}
