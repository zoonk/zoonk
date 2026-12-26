import { getCertificatePath } from "@zoonk/utils/certificate-links";
import { MAIN_URL } from "@zoonk/utils/url";

/** Where anyone checks a certificate, and whoever has it prints it. */
export function getCertificateUrl(code: string): string {
  return new URL(getCertificatePath(code), MAIN_URL).toString();
}
