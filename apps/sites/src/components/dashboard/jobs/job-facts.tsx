import { type CompanyJobDetail } from "@zoonk/core/brands/openings/get-company-job";
import { CopyButton } from "@zoonk/dashboard/page/copy-button";
import { useExtracted } from "next-intl";
import { FactList } from "../fact-list";
import { toShownAddress } from "./web-address";

function OutsideLink({ href }: { href: string }) {
  return (
    <a className="soft-link hit-area relative" href={href} rel="noreferrer" target="_blank">
      {toShownAddress(href)}
    </a>
  );
}

/** The address where people prepare for a job, to put in the posting, and where they apply. */
export function JobFacts({ address, job }: { address: string; job: CompanyJobDetail }) {
  const t = useExtracted();
  const share = `https://${address}/jobs/${job.slug}`;
  const shareLabel = t("Link to share");

  const facts = [
    job.isOpen && {
      name: shareLabel,
      value: (
        <span className="-my-1.5 flex items-center gap-1">
          <OutsideLink href={share} />
          <CopyButton label={shareLabel} value={share} />
        </span>
      ),
    },
    { name: t("Apply at"), value: <OutsideLink href={job.applyUrl} /> },
  ].filter((fact) => typeof fact === "object" && fact !== null);

  return <FactList facts={facts} />;
}

/** Where a job is, or that it's closed. */
export function JobSummary({ job: { isOpen, place, team } }: { job: CompanyJobDetail }) {
  const t = useExtracted();

  const words = [
    !isOpen && t({ description: "A job that no longer takes applications.", message: "Closed" }),
    place,
    team,
  ].filter(Boolean);

  return words.join(" · ");
}
