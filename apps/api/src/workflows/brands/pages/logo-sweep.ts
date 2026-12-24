import { deliverCourseContent } from "../../_shared/course-content-notification";
import { settle } from "../../_shared/workflow-report";
import { listOwedLogosStep, saveBrandLogoStep } from "../steps/logo-steps";

export async function findOwedLogos() {
  const companies = await listOwedLogosStep();

  await settle(
    "brandLogos",
    companies.map((id) => deliverCourseContent(saveBrandLogoStep(id))),
  );
}
