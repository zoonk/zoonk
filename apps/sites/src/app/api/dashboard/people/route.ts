import { type ExportedPerson, openPeopleFile } from "@zoonk/core/brands/people/export-people";

const HEADER = ["name", "email", "username", "learning", "lessons_finished", "follows", "since"];

/**
 * A spreadsheet runs a cell that starts like a formula, and people write their own names. Some
 * countries' spreadsheets split on `;` even inside quotes, so what follows any separator counts as a
 * cell's start too.
 */
const FORMULA_START = /(?<before>^|[;,\t\r\n])(?<space>\s*)(?<sign>[=+\-@])/gu;

function csvField(value: string): string {
  const safe = value.replaceAll(FORMULA_START, "$<before>$<space>'$<sign>");
  return `"${safe.replaceAll('"', '""')}"`;
}

function csvLine(fields: string[]): string {
  return `${fields.map((field) => csvField(field)).join(",")}\r\n`;
}

function personLine(person: ExportedPerson): string {
  return csvLine([
    person.name,
    person.email,
    person.username ?? "",
    person.learning ?? "",
    String(person.lessons),
    person.follows ? "yes" : "no",
    person.joinedAt.toISOString().slice(0, "2000-01-01".length),
  ]);
}

/** Written as it's read, so a long list never sits whole in memory. */
function csvFile(people: AsyncGenerator<ExportedPerson>) {
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await people.next();

      if (next.done) {
        controller.close();
        return;
      }

      controller.enqueue(encoder.encode(personLine(next.value)));
    },
    start(controller) {
      controller.enqueue(encoder.encode(csvLine(HEADER)));
    },
  });
}

/** The file of an approved export, once its admin comes back from approving it. */
export async function GET(request: Request) {
  const file = new URL(request.url).searchParams.get("file") ?? "";
  const opened = await openPeopleFile({ file });

  if (opened.status !== "ready") {
    return new Response(null, { status: 404 });
  }

  return new Response(csvFile(opened.people), {
    headers: {
      "cache-control": "private, no-store",
      "content-disposition": `attachment; filename="${opened.slug}-people.csv"`,
      "content-type": "text/csv; charset=utf-8",
    },
  });
}
