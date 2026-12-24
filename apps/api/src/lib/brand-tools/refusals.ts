import { httpStatus } from "@/lib/api-errors";
import { type RunRefusal } from "@zoonk/core/brands/capabilities/run-capability";
import { type CompanyProduct } from "@zoonk/core/companies/get-company-editor";

export type ToolRefusal = {
  code: string;
  message: string;
  status: number;
  /** Where a person can do something about it. */
  url?: string;
};

function describeForbidden(needs: string | undefined): string {
  return needs
    ? `This connection can't do that: it wasn't allowed ${needs}. The person can connect again and allow it.`
    : "This person's role in the company can't do that. An owner can change it.";
}

const NO_PLAN: Record<CompanyProduct, string> = {
  brands: "This company's page has no active plan, which this needs. An owner can see it at",
  teams:
    "This company has no active plan, which this needs. Whoever runs the company can see it at",
};

/** The same words over the API, MCP and the command line, for an AI or a person to act on. */
export function describeRefusal(refusal: RunRefusal): ToolRefusal {
  if (refusal.status === "unauthorized") {
    return {
      code: "UNAUTHORIZED",
      message: "This connection ended. Connect again.",
      status: httpStatus.unauthorized,
    };
  }

  if (refusal.status === "forbidden") {
    return {
      code: refusal.needs ? "SCOPE_REQUIRED" : "ROLE_REQUIRED",
      message: describeForbidden(refusal.needs),
      status: httpStatus.forbidden,
    };
  }

  if (refusal.status === "subscriptionNeeded") {
    return {
      code: "PLAN_REQUIRED",
      message: `${NO_PLAN[refusal.product]} ${refusal.billingUrl}`,
      status: httpStatus.paymentRequired,
      url: refusal.billingUrl,
    };
  }

  if (refusal.status === "tooManyWaiting") {
    return {
      code: "TOO_MANY_WAITING",
      message: `50 suggestions already wait for someone to read them, so this one wasn't stored. They can approve or turn them down at ${refusal.reviewUrl ?? "the dashboard"}, or withdraw_changes takes yours back.`,
      status: httpStatus.tooManyRequests,
      ...(refusal.reviewUrl && { url: refusal.reviewUrl }),
    };
  }

  if (refusal.status === "invalid") {
    return { code: "INVALID", message: refusal.message, status: httpStatus.badRequest };
  }

  return {
    code: "NOT_FOUND",
    message:
      "message" in refusal
        ? refusal.message
        : "No company of yours has that name, or this connection is for another one.",
    status: httpStatus.notFound,
  };
}
