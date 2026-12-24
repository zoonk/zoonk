import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { matchCapability } from "@/lib/brand-tools/match-capability";
import { readQuery } from "@/lib/brand-tools/read-query";
import { describeRefusal } from "@/lib/brand-tools/refusals";
import { readBody } from "@/lib/request-input";
import {
  COMPANY_PRODUCTS,
  listToolCompanies,
} from "@zoonk/core/brands/capabilities/list-companies";
import {
  type RunRefusal,
  runBrandCapability,
} from "@zoonk/core/brands/capabilities/run-capability";
import { isJsonObject } from "@zoonk/utils/json";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";

type Context = RouteContext<"/v1/companies/[[...path]]">;

function refuse(refusal: RunRefusal): Response {
  const { status, ...error } = describeRefusal(refusal);
  return NextResponse.json({ error }, { status });
}

async function readSentBody(request: NextRequest): Promise<unknown> {
  return readBody(request, z.unknown(), { emptyBody: {} });
}

const productSchema = z.enum(COMPANY_PRODUCTS).default("brands");

async function listCompanies(searchParams: URLSearchParams): Promise<Response> {
  const { data: product } = productSchema.safeParse(searchParams.get("product") ?? undefined);

  if (!product) {
    return refuse({ message: "product is brands or teams", status: "invalid" });
  }

  const result = await listToolCompanies({ product });

  return result.status === "ready"
    ? NextResponse.json({ companies: result.companies })
    : refuse(result);
}

async function handle(request: NextRequest, { params }: Context): Promise<Response> {
  const { path = [] } = await params;
  const { method, nextUrl } = request;
  const [company, ...segments] = path;

  if (company === undefined) {
    return method === "GET"
      ? listCompanies(nextUrl.searchParams)
      : errors.notFound("No operation at this path");
  }

  const match = matchCapability({ method, segments });

  if (!match) {
    return errors.notFound("No operation at this path");
  }

  const { capability, named } = match;

  const sent =
    method === "GET"
      ? readQuery(capability.input, nextUrl.searchParams)
      : await readSentBody(request);

  const input = isJsonObject(sent) ? { ...sent, ...named } : sent;
  const result = await runBrandCapability({ capability, company, input });
  return result.status === "ok" ? NextResponse.json(result.data) : refuse(result);
}

/** Every capability of a company's AI tools, each at the address its definition names. */
export const GET = withApiErrorBoundary("/v1/companies/[[...path]]", handle);
export const POST = withApiErrorBoundary("/v1/companies/[[...path]]", handle);
