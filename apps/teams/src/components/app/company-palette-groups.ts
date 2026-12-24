import { useSettingsPlaces } from "@/components/settings/settings-places";
import { getCompanyPath } from "@/lib/company-paths";
import { getPersonPath, getTrainingPath } from "@/lib/lead-paths";
import { getGivenPath, getPracticePath } from "@/lib/learn-paths";
import { PATHS_PATH } from "@/lib/month-paths";
import { hasSettings, leadsPeople } from "@/lib/places";
import { getCertificatePath, getRequirementPath } from "@/lib/required-paths";
import { DOCUMENTS_PATH, getDocumentPath, getDraftPath } from "@/lib/training-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { type CompanySearch } from "@zoonk/core/teams/search/search-company";
import { searchByWords } from "@zoonk/utils/word-search";
import {
  AwardIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  FileTextIcon,
  GlobeIcon,
  type LucideIcon,
  MessagesSquareIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useCompanyPlaces, usePlaceNames } from "./company-places";

export type PaletteItem = {
  detail?: string | null;
  href: string;
  /** Null for a person, whose initials are their mark. */
  icon: LucideIcon | null;
  id: string;
  label: string;
};

type PaletteGroup = { items: PaletteItem[]; label: string };

const CERTIFICATES_PATH = "/courses/certificates";

const NOTHING: CompanySearch = {
  certificates: [],
  courses: [],
  documents: [],
  people: [],
  practices: [],
  required: [],
};

/** The sidebar's own pages, and once somebody types, the ones inside them too. */
function usePages(company: MyCompany, words: string): PaletteItem[] {
  const t = useExtracted();
  const places = useCompanyPlaces();
  const inSettings = useSettingsPlaces(company);
  const { address, role } = company;

  const toPage = ({ icon, label, path }: { icon: LucideIcon; label: string; path: string }) => {
    const href = getCompanyPath(address, path);
    return { href, icon, id: href, label };
  };

  const listed = places ? [...places.places, ...(places.settings ? [places.settings] : [])] : [];
  const pages = listed.map(({ href, icon, label }) => ({ href, icon, id: href, label }));

  if (!words) {
    return pages;
  }

  return [
    ...pages,
    ...(role === "learns"
      ? []
      : [
          toPage({ icon: FileTextIcon, label: t("Documents"), path: DOCUMENTS_PATH }),
          toPage({
            icon: CalendarDaysIcon,
            label: t({
              description:
                "The page of what each new person at a company gets in their first month.",
              message: "First months",
            }),
            path: PATHS_PATH,
          }),
        ]),
    toPage({
      icon: AwardIcon,
      label: t({
        description:
          "Row that opens the certificates of whoever is reading, from work and elsewhere.",
        message: "Your certificates",
      }),
      path: CERTIFICATES_PATH,
    }),
    ...(hasSettings(company) ? inSettings.map((place) => toPage(place)) : []),
  ];
}

type Found = Pick<CompanySearch["courses"][number], "id" | "isReady" | "isRequired">;

function useFound(company: MyCompany, found: CompanySearch): PaletteGroup[] {
  const t = useExtracted();
  const names = usePlaceNames();
  const { address, role } = company;

  // As on Courses: a finished one opens on how it goes, for whoever sees that. A draft, or a law's, on its lessons.
  const toMade = ({ id, isReady, isRequired }: Found) =>
    isReady && !isRequired && leadsPeople(company)
      ? getTrainingPath(address, id)
      : getDraftPath({ company: address, trainingId: id });

  // Whoever also makes them finds two by one name: theirs to do, and where it's made.
  const toDetail = (workId: string | null) => (workId && role !== "learns" ? t("For you") : null);

  return [
    {
      items: found.people.map(({ id, name }) => ({
        href: getPersonPath(address, id),
        icon: null,
        id,
        label: name,
      })),
      label: names.people,
    },
    {
      items: found.courses.map(({ id, isMade, isReady, isRequired, title, workId }) => ({
        detail: toDetail(workId),
        href: isMade ? toMade({ id, isReady, isRequired }) : getGivenPath(address, id),
        icon: isRequired ? ShieldCheckIcon : BookOpenIcon,
        id,
        label: title,
      })),
      label: names.courses,
    },
    {
      items: found.practices.map(({ id, isMade, title, workId }) => ({
        detail: toDetail(workId),
        href: isMade
          ? getCompanyPath(address, `/practice/situation/${id}`)
          : getPracticePath({ company: address, situationId: id, ...(workId && { workId }) }),
        icon: MessagesSquareIcon,
        id: workId ?? id,
        label: title,
      })),
      label: names.practice,
    },
    {
      items: found.required.map(({ id, title }) => ({
        href: getRequirementPath(address, id),
        icon: ShieldCheckIcon,
        id,
        label: title,
      })),
      label: names.required,
    },
    {
      items: found.certificates.map(({ code, id, title }) => ({
        href: code ? getCertificatePath(code) : getCompanyPath(address, CERTIFICATES_PATH),
        icon: AwardIcon,
        id,
        label: title,
      })),
      label: t("Certificates"),
    },
    {
      items: found.documents.map(({ id, isFile, title }) => ({
        href: getDocumentPath({ company: address, documentId: id }),
        icon: isFile ? FileTextIcon : GlobeIcon,
        id,
        label: title,
      })),
      label: t("Documents"),
    },
  ];
}

/** What the palette lists. An answer to earlier letters keeps only what still matches, until the next one is in. */
export function usePaletteGroups({
  company,
  found,
  words,
}: {
  company: MyCompany;
  found: CompanySearch | null;
  words: string;
}): PaletteGroup[] {
  const t = useExtracted();
  const pages = usePages(company, words);
  const groups = [...useFound(company, found ?? NOTHING), { items: pages, label: t("Pages") }];

  return groups
    .map(({ items, label }) => ({
      items: searchByWords(items, { search: words, toText: (item) => item.label }),
      label,
    }))
    .filter(({ items }) => items.length > 0);
}
