import { AdminNameCell } from "@/components/admin-name-cell";
import { type AdminTableColumn, AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { CopyLinkButton } from "@/components/copy-link-button";
import { RefreshWhileMaking } from "@/components/refresh-while-making";
import { StateMark } from "@/components/state-mark";
import { type ListedPageRequest, listPageRequests } from "@/data/page-requests/list-page-requests";
import { countryName } from "@/lib/country-name";
import { getCoursePageUrl } from "@/lib/course-page-url";
import { languageName } from "@/lib/language-filter";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { isPageRunLost } from "@zoonk/core/page-requests/lost-page-run";
import { TableCell } from "@zoonk/ui/components/table";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { MakePageButton } from "./new-page-button";
import { type PageKind } from "./new-page-form";

const COLUMNS: AdminTableColumn[] = [
  { label: "Asked for", twoLines: true },
  { label: "State", size: "text" },
  { align: "right", label: "", size: "wide" },
];

function RequestState({ state }: { state: ListedPageRequest["state"] }) {
  if (state === "noNotice") {
    return <StateMark state="stuck">No official notice found</StateMark>;
  }

  if (state === "ready") {
    return <StateMark state="completed">Ready</StateMark>;
  }

  return state === "failed" ? (
    <StateMark state="failed">Couldn&apos;t make it</StateMark>
  ) : (
    <StateMark state="running">Making it</StateMark>
  );
}

function RequestAction({ kind, request }: { kind: PageKind; request: ListedPageRequest }) {
  if (request.state === "making") {
    return null;
  }

  return request.state === "ready" && request.course ? (
    <CopyLinkButton link={getCoursePageUrl(request.course)} name={request.course.title} />
  ) : (
    <MakePageButton again draft={request} kind={kind} />
  );
}

function getRecordHref({ course, state }: ListedPageRequest) {
  if (state !== "ready" || !course) {
    return null;
  }

  return course.examBlueprintId
    ? (`/exams/${course.examBlueprintId}` as const)
    : (`/courses/${course.id}` as const);
}

/** Pages staff asked for, over the list they join once they're up. */
export async function PageRequestList({ kind }: { kind: PageKind }) {
  const [listed, now] = await Promise.all([listPageRequests(kind), getRequestInstant()]);

  const requests = listed.map((request) => ({
    ...request,
    state: isPageRunLost({ now, request }) ? ("failed" as const) : request.state,
  }));

  if (requests.length === 0) {
    return null;
  }

  return (
    <>
      {requests.some((request) => request.state === "making") && <RefreshWhileMaking />}

      <AdminTableColumns columns={COLUMNS} emptyLabel="" isEmpty={false}>
        {requests.map((request) => (
          <AdminTableRow key={request.id}>
            <AdminNameCell
              note={[
                languageName(request.language),
                request.country && countryName(request.country),
              ]
                .filter(Boolean)
                .join(FACT_SEPARATOR)}
              href={getRecordHref(request)}
              title={(request.state === "ready" && request.course?.title) || request.name}
            />
            <TableCell>
              <RequestState state={request.state} />
            </TableCell>
            <TableCell>
              <RequestAction kind={kind} request={request} />
            </TableCell>
          </AdminTableRow>
        ))}
      </AdminTableColumns>
    </>
  );
}
