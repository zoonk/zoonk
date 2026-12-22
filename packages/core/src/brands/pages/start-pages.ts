import "server-only";
import { getApiDeploymentHeaders } from "@zoonk/utils/api-deployment";
import { API_URL } from "@zoonk/utils/url";
import { FOLLOW_UP_SECRET_HEADER } from "../../follow-ups/follow-up-contract";
import { type PageJob } from "./request-page";

export async function startPages(jobs: PageJob[]) {
  if (jobs.length === 0) {
    return;
  }

  const secret = process.env.APP_FOLLOW_UP_SECRET;

  if (!secret) {
    throw new Error("Missing page workflow secret");
  }

  const response = await fetch(`${API_URL}/internal/brand-pages/start`, {
    body: JSON.stringify({ jobs }),
    cache: "no-store",
    headers: {
      ...(await getApiDeploymentHeaders()),
      "Content-Type": "application/json",
      [FOLLOW_UP_SECRET_HEADER]: secret,
    },
    method: "POST",
  });

  await response.body?.cancel();

  if (!response.ok) {
    throw new Error(`Page workflow start returned ${response.status}`);
  }
}
