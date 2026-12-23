import "server-only";
import { readTool } from "../../companies/company-caller";

/** Whether this request's token still opens anything. What it may do is each capability's to check. */
export async function checkToolToken(): Promise<{ clientId: string; scopes: string[] } | null> {
  const tool = await readTool();
  return tool && { clientId: tool.clientId, scopes: tool.scopes };
}
