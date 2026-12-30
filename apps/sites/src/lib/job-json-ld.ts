import "server-only";
import { type BrandOpeningView } from "@zoonk/core/brands/openings/contract";
import { type JsonLdObject } from "@zoonk/ui/components/json-ld";
import { getCountryChoices, isCountryCode } from "@zoonk/utils/countries";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { normalizeString } from "@zoonk/utils/string";

const EMPLOYMENT = {
  contract: "CONTRACTOR",
  fullTime: "FULL_TIME",
  internship: "INTERN",
  partTime: "PART_TIME",
  temporary: "TEMPORARY",
} as const;

const PAY_PERIOD = { hour: "HOUR", month: "MONTH", year: "YEAR" } as const;

function toCountry({ languages, name }: { languages: readonly string[]; name: string }) {
  if (isCountryCode(name)) {
    return name;
  }

  return languages
    .flatMap((userLanguage) => getCountryChoices({ userLanguage }))
    .find((country) => normalizeString(country.name) === normalizeString(name))?.code;
}

/** “Bielefeld, Germany” as a search engine reads it; undefined for a place that names no country. */
function toAddress({ languages, place }: { languages: readonly string[]; place: string }) {
  const parts = place.split(",").map((part) => part.trim());
  const country = toCountry({ languages, name: parts.at(-1) ?? "" });
  const town = parts.slice(0, -1).join(", ");

  return country ? { country, town } : undefined;
}

function toWhere(job: BrandOpeningView): JsonLdObject | null {
  const languages = [
    ...new Set(["en", job.writtenIn, job.language].filter((code) => code !== null)),
  ];

  const places = job.place?.split(" · ") ?? [];

  const addresses = places.flatMap((place) => toAddress({ languages, place }) ?? []);

  if (addresses.length === 0 || addresses.length < places.length) {
    return null;
  }

  if (job.workMode === "remote") {
    return {
      applicantLocationRequirements: addresses.map(({ country }) => ({
        "@type": "Country",
        name: country,
      })),
      jobLocationType: "TELECOMMUTE",
    };
  }

  return addresses.every(({ town }) => town)
    ? {
        jobLocation: addresses.map(({ country, town }) => ({
          "@type": "Place",
          address: { "@type": "PostalAddress", addressCountry: country, addressLocality: town },
        })),
      }
    : null;
}

function toDescription({ sections }: BrandOpeningView): string {
  return sections
    .map(({ kind, lines }) =>
      kind === "about" || kind === "company"
        ? lines.map(({ text }) => `<p>${escapeHtml(text)}</p>`).join("")
        : `<ul>${lines.map(({ text }) => `<li>${escapeHtml(text)}</li>`).join("")}</ul>`,
    )
    .join("");
}

function toSalary({ pay }: BrandOpeningView): JsonLdObject | undefined {
  return pay && pay.min !== null && pay.max !== null && pay.currency && pay.period
    ? {
        "@type": "MonetaryAmount",
        currency: pay.currency,
        value: {
          "@type": "QuantitativeValue",
          maxValue: pay.max,
          minValue: pay.min,
          unitText: PAY_PERIOD[pay.period],
        },
      }
    : undefined;
}

/**
 * The job for search engines, whose rules want the whole posting: when it was published, where it is,
 * what the work is and what it asks for. Null for one that lacks any of it.
 */
export function jobJsonLd({
  company,
  job,
}: {
  company: { canonicalHost: string; logo: string | null; name: string };
  job: BrandOpeningView;
}): JsonLdObject | null {
  const where = toWhere(job);
  const has = (wanted: string) => job.sections.some(({ kind }) => kind === wanted);

  if (!job.isOpen || !job.postedOn || !where || !has("does") || !has("asks")) {
    return null;
  }

  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    ...where,
    baseSalary: toSalary(job),
    datePosted: job.postedOn,
    description: toDescription(job),
    directApply: false,
    employmentType: job.employment ? EMPLOYMENT[job.employment] : undefined,
    hiringOrganization: {
      "@type": "Organization",
      logo: company.logo ?? undefined,
      name: company.name,
      sameAs: `https://${company.canonicalHost}`,
    },
    title: job.title,
    validThrough: job.closesOn ? `${job.closesOn}T23:59` : undefined,
  };
}
