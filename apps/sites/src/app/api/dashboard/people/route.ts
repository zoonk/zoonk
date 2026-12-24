import { type ExportedPerson, openPeopleFile } from "@zoonk/core/brands/people/export-people";
import { getLearnerClock } from "@zoonk/learner-web/lib/learner/learner-clock";
import { toCsvLine } from "@zoonk/utils/csv";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";

const HEADER = ["name", "email", "username", "learning", "lessons_finished", "follows", "since"];

function personLine(person: ExportedPerson, timeZone: string): string {
  return toCsvLine([
    person.name,
    person.email,
    person.username ?? "",
    person.learning ? (person.learning.title ?? "A personal plan") : "",
    String(person.lessons),
    person.follows ? "yes" : "no",
    getDateInTimeZone({ date: person.joinedAt, timeZone })
      .toISOString()
      .slice(0, "2000-01-01".length),
  ]);
}

/** Written as it's read, so a long list never sits whole in memory. */
function csvFile(people: AsyncGenerator<ExportedPerson>, timeZone: string) {
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await people.next();

      if (next.done) {
        controller.close();
        return;
      }

      controller.enqueue(encoder.encode(personLine(next.value, timeZone)));
    },
    start(controller) {
      controller.enqueue(encoder.encode(toCsvLine(HEADER)));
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

  const { timeZone } = await getLearnerClock();

  return new Response(csvFile(opened.people, timeZone), {
    headers: {
      "cache-control": "private, no-store",
      "content-disposition": `attachment; filename="${opened.slug}-people.csv"`,
      "content-type": "text/csv; charset=utf-8",
    },
  });
}
