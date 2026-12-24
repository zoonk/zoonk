import { readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { seeProofFile, seeSentFile } from "@zoonk/core/teams/proof/open-file";
import { openProofFile } from "@zoonk/core/teams/proof/proof-files";
import { httpStatus } from "@zoonk/utils/http-status";

const FILES = { proof: seeProofFile, sent: seeSentFile } as const;

function isKind(kind: string): kind is keyof typeof FILES {
  return Object.hasOwn(FILES, kind);
}

/** The photo behind a record, for whoever may read that record. The storage's own address never leaves us. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/proof-files/[kind]/[id]">,
) {
  const { id, kind } = await params;
  const company = new URL(request.url).searchParams.get("company") ?? "";

  const answer = isKind(kind) ? await readTeams(FILES[kind], { company, input: { id } }) : null;
  const file = answer?.status === "ready" ? await openProofFile(answer.data.url) : null;

  return file
    ? new Response(file.stream, {
        headers: {
          "cache-control": "private, no-store",
          "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          "content-type": file.contentType,
          "x-content-type-options": "nosniff",
        },
      })
    : new Response(null, { status: httpStatus.notFound });
}
