import { toIsoDay } from "@/lib/days";
import { readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { listEverythingGiven, listPaidMinutes } from "@zoonk/core/teams/results/files";
import { CSV_START, toCsvLine } from "@zoonk/utils/csv";
import { httpStatus } from "@zoonk/utils/http-status";

type Table = { header: readonly string[]; rows: readonly (readonly string[])[] };

const dayOf = (day: Date | null) => (day ? toIsoDay(day) : "");

async function readTraining(company: string): Promise<TeamsAnswer<Table>> {
  const given = await readTeams(listEverythingGiven, { company, input: {} });

  return given.status === "ready"
    ? {
        data: {
          header: ["name", "number", "teams", "what", "due", "started", "finished", "test"],
          rows: given.data.map(
            ({ doneOn, dueOn, groups, name, number, passed, startedOn, title }) => [
              name,
              number ?? "",
              groups.join(" / "),
              title ?? "",
              dayOf(dueOn),
              dayOf(startedOn),
              dayOf(doneOn),
              passed === "passed" ? "passed" : "",
            ],
          ),
        },
        status: "ready",
      }
    : given;
}

/** Planned minutes, the same for everybody who finished. Never how long anybody took. */
async function readPayroll(company: string, month: string): Promise<TeamsAnswer<Table>> {
  const paid = await readTeams(listPaidMinutes, { company, input: { month } });

  return paid.status === "ready"
    ? {
        data: {
          header: ["name", "number", "what", "finished", "minutes"],
          rows: paid.data.map(({ doneOn, minutes, name, number, title }) => [
            name,
            number ?? "",
            title ?? "",
            dayOf(doneOn),
            String(minutes),
          ]),
        },
        status: "ready",
      }
    : paid;
}

/** A table of a company's, for whoever may read each row of it: the same capability as the page's. */
export async function GET(request: Request, { params }: RouteContext<"/api/tables/[kind]">) {
  const { kind } = await params;
  const asked = new URL(request.url).searchParams;
  const company = asked.get("company") ?? "";

  if (kind !== "payroll" && kind !== "training") {
    return new Response(null, { status: httpStatus.notFound });
  }

  const month = asked.get("month") ?? "";
  const table = await (kind === "payroll" ? readPayroll(company, month) : readTraining(company));

  if (table.status !== "ready") {
    return new Response(null, { status: httpStatus.notFound });
  }

  const { header, rows } = table.data;
  const name = [company, kind, month].filter(Boolean).join("-");

  const file = [CSV_START, ...[header, ...rows].map((row) => toCsvLine(row))].join("");

  return new Response(file, {
    headers: {
      "cache-control": "private, no-store",
      "content-disposition": `attachment; filename="${name.replaceAll(/[^\w-]/gu, "")}.csv"`,
      "content-type": "text/csv; charset=utf-8",
    },
  });
}
