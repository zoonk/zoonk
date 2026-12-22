import { httpStatus } from "@/lib/api-errors";

/** Proves to OpenAI's plugin directory that this address is ours, with the token its portal shows. */
export function GET() {
  const token = process.env.OPENAI_APPS_CHALLENGE;

  return token
    ? new Response(token, { headers: { "content-type": "text/plain" } })
    : new Response(null, { status: httpStatus.notFound });
}
