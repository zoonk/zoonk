import { createHash } from "node:crypto";
import { startOnce } from "@/workflows/_shared/run-token";
import { type Mode, clockPlan, clockResearch } from "@/workflows/plan-clock";
import { getRun } from "workflow/api";

export async function POST(request: Request) {
  if (
    process.env.VERCEL_TARGET_ENV !== "preview" ||
    createHash("sha256")
      .update(request.headers.get("x-trial") ?? "")
      .digest("hex") !== "c2178f584cc8b9c654ac5de1882f517c62babb5ca6d8471ce48a462f674c3a2a"
  ) {
    return new Response(null, { status: 404 });
  }

  const params = new URL(request.url).searchParams;
  const mode = params.get("mode");

  if (
    mode !== "split" &&
    mode !== "joined" &&
    mode !== "solo" &&
    mode !== "narrow" &&
    mode !== "prime"
  ) {
    return new Response(null, { status: 400 });
  }

  return sendGoal(mode, params.has("short"));
}

async function sendGoal(mode: Mode, short: boolean) {
  const id = crypto.randomUUID();
  const sent = Date.now();

  const researchId =
    mode === "split" || mode === "narrow"
      ? await startOnce(clockResearch, [], `clock-research:${id}`)
      : null;

  const submitted = Date.now();
  const plan = await startOnce(clockPlan, [mode, researchId, short], `clock-plan:${id}`);
  const admitted = Date.now();

  return new Response(getRun(plan).getReadable<string>().pipeThrough(new TextEncoderStream()), {
    headers: {
      "content-type": "application/x-ndjson",
      "x-clock": [sent, submitted, admitted].join(","),
    },
  });
}
