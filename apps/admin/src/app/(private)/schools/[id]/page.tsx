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
import { type ShownContract } from "@zoonk/core/contracts/shown-contract";
import { type SchoolCustomerDetail } from "@zoonk/core/schools/staff/get-customer";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { type Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddSchoolButton } from "../add-school";
import { countryOf } from "../school-words";
import { GivePlanButton } from "./give-plan-button";
import { toDraft, toFacts } from "./plan-draft";
import { RequestSection, SchoolContract } from "./school-contract";
import { SchoolHistory } from "./school-history";
import { SchoolMenu } from "./school-menu";
import { SchoolPlaces } from "./school-places";
import { SchoolUse } from "./school-use";
import { WaitingAgreements } from "./waiting-agreements";

export const metadata: Metadata = { title: "School" };

const PARENTS = [{ href: "/schools", label: "Schools" }];

const KIND_WORDS = { network: "Network", school: null, solo: "A teacher alone" } as const;

function getTabs({ school, schools }: SchoolCustomerDetail) {
  return [
    { label: "Contract", value: "contract" as const },
    ...(school.kind === "network"
      ? [{ count: schools.length, label: "Schools", value: "schools" as const }]
      : []),
    { label: "Use", value: "use" as const },
    { label: "History", value: "history" as const },
  ];
}

/** The last day of the plan that can still be ended early. */
function findRunning({ contracts, currentId }: SchoolCustomerDetail) {
  const current = contracts.find(({ id }) => id === currentId);

  return current?.endsOn && ["active", "trial", "upcoming"].includes(current.stage)
    ? { endsOn: current.endsOn.toISOString().slice(0, "YYYY-MM-DD".length), id: current.id }
    : null;
}

function SchoolHeader({
  customer,
  startsOpen,
}: {
  customer: SchoolCustomerDetail;
  startsOpen: boolean;
}) {
  const { contracts, plans, school, schools, students, today } = customer;
  const running = findRunning(customer);
  const request = contracts.find(({ state }) => state === "asked") ?? null;
  const draft = toDraft(customer);

  return (
    <AdminDetailHeader
      actions={
        <GivePlanButton
          draft={draft}
          hasPlan={running !== null}
          key={JSON.stringify([draft, plans])}
          name={school.name}
          places={schools}
          requestId={request?.id ?? null}
          running={plans}
          schoolId={school.id}
          startsOpen={startsOpen}
        />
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
          requestId={request?.id ?? null}
          running={running}
          schoolId={school.id}
          today={today}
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

  if (tab === "use") {
    return (
      <Suspense fallback={<AdminSectionSkeleton />}>
        <SchoolUse id={customer.school.id} />
      </Suspense>
    );
  }

  return tab === "history" ? (
    <SchoolHistory customer={customer} />
  ) : (
    <SchoolContract customer={customer} />
  );
}

/** Somebody who asked to talk before they had a school here. */
function RequestPage({ request }: { request: ShownContract }) {
  const name = request.contactName ?? "Someone";

  return (
    <>
      <AdminDetailHeader
        actions={<AddSchoolButton requestId={request.id} />}
        facts={["Asked to talk", "Not here yet"]}
        menu={
          <SchoolMenu
            name={name}
            requestId={request.id}
            running={null}
            schoolId={null}
            today={request.createdAt.toISOString().slice(0, "YYYY-MM-DD".length)}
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
    const request = await getRequest(id);
    return request ? <RequestPage request={request} /> : notFound();
  }

  const tabs = getTabs(customer);
  const tab = readAdminTab({ tabs, value: requestedTab });

  return (
    <>
      <SchoolHeader customer={customer} startsOpen={give !== undefined} />
      <AdminDetailBody>
        <WaitingAgreements customer={customer} />
        <AdminRecordTabs
          current={tab}
          label={customer.school.name}
          path={`/schools/${id}`}
          tabs={tabs}
        />
        <SchoolTab customer={customer} tab={tab} />
      </AdminDetailBody>
    </>
  );
}

export default function SchoolPage(props: PageProps<"/schools/[id]">) {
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
        <SchoolDetail {...props} />
      </Suspense>
    </AdminDetailPage>
  );
}
