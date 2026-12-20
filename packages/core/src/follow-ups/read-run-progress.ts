import "server-only";
import { getApiDeploymentHeaders } from "@zoonk/utils/api-deployment";
import { API_URL } from "@zoonk/utils/url";
import { FOLLOW_UP_SECRET_HEADER } from "./follow-up-contract";

export async function readRunProgress(
  path: "mind-map-run" | "outline-run",
  input: unknown,
): Promise<unknown> {
  const secret = process.env.APP_FOLLOW_UP_SECRET;

  if (!secret) {
    throw new Error("Missing APP_FOLLOW_UP_SECRET for workflow progress");
  }

  const response = await fetch(`${API_URL}/internal/${path}`, {
    body: JSON.stringify(input),
    cache: "no-store",
    headers: {
      ...(await getApiDeploymentHeaders()),
      "Content-Type": "application/json",
      [FOLLOW_UP_SECRET_HEADER]: secret,
    },
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(`Workflow progress returned ${response.status}`);
  }

  return response.json();
}
