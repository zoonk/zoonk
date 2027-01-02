import "server-only";
import { readTool } from "../../companies/company-caller";
import { type CompanyProduct, findProduct } from "../../companies/get-company-editor";

/** Whether this request's token still opens anything. What it may do is each capability's to check. */
export async function checkToolToken(): Promise<{
  clientId: string;
  /** What the company its person picked is for. Null when the token opens all of theirs. */
  product: CompanyProduct | null;
  scopes: string[];
} | null> {
  const tool = await readTool();

  return (
    tool && {
      clientId: tool.clientId,
      product: tool.organizationId ? await findProduct(tool.organizationId) : null,
      scopes: tool.scopes,
    }
  );
}
