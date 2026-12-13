import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withOwnedCertificateLinks } from "@/lib/certificate-links";
import { listCurrentUserCertificates } from "@zoonk/core/certificates/list-certificates";
import { NextResponse } from "next/server";

async function listCertificates() {
  const result = await listCurrentUserCertificates();

  if (result.status !== "ready") {
    return errors.unauthorized();
  }

  return NextResponse.json({
    certificates: result.certificates.map((certificate) => withOwnedCertificateLinks(certificate)),
  });
}

export const GET = withApiErrorBoundary("/v1/me/certificates", listCertificates);
