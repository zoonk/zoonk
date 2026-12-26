import { start } from "workflow/api";
import { openFileWorkflow } from "@/workflows/office-lab/workflow";

export async function POST(request: Request) {
  const { base64, contentType } = (await request.json()) as { base64: string; contentType: string };
  const run = await start(openFileWorkflow, [{ base64, contentType }]);
  return Response.json(await run.returnValue);
}
