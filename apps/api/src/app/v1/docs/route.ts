import { ApiReference } from "@scalar/nextjs-api-reference";
import { REFERENCE_CSS } from "./reference-css";

// oxlint-disable-next-line new-cap -- Scalar's ApiReference is a factory, not a class.
const renderReference = ApiReference({
  customCss: REFERENCE_CSS,
  showDeveloperTools: "never",
  theme: "default",
  url: "/v1/docs/openapi.json",
});

export function GET() {
  return renderReference();
}
