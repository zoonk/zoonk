import { type Requirement } from "../../requirement-contract";

type OfficialText = Requirement["texts"][number];

const LAWS = "https://www.gesetze-im-internet.de";
const READ_ON = "2026-12-23";

export const AGG: OfficialText = {
  id: "agg",
  name: "AGG",
  readOn: READ_ON,
  title: "Allgemeines Gleichbehandlungsgesetz",
  url: `${LAWS}/agg/BJNR189710006.html`,
};

export const GERMANY_WORKPLACES: OfficialText = {
  id: "germany-workplaces",
  name: "Germany, ArbStättV",
  readOn: READ_ON,
  title: "Arbeitsstättenverordnung, § 6 Unterweisung der Beschäftigten",
  url: `${LAWS}/arbst_ttv_2004/__6.html`,
};

export const GERMANY_CYBERSECURITY: OfficialText = {
  id: "germany-cybersecurity",
  name: "Germany, BSIG",
  readOn: READ_ON,
  title: "BSI-Gesetz, § 38 Umsetzungs-, Überwachungs- und Schulungspflicht für Geschäftsleitungen",
  url: `${LAWS}/bsig_2025/__38.html`,
};

export const GERMANY_PREVENTION: OfficialText = {
  id: "germany-prevention",
  name: "Germany, DGUV Vorschrift 1",
  readOn: READ_ON,
  title: "DGUV Vorschrift 1, Grundsätze der Prävention",
  url: "https://publikationen.dguv.de/widgets/pdf/download/article/2909",
};

export const GERMANY_PREVENTION_GUIDE: OfficialText = {
  id: "germany-prevention-guide",
  name: "Germany, DGUV Regel 100-001",
  readOn: READ_ON,
  title: "DGUV Regel 100-001, Grundsätze der Prävention",
  url: "https://publikationen.dguv.de/widgets/pdf/download/article/2942",
};

export const ARBGG_61B: OfficialText = {
  id: "arbgg-61b",
  name: "§ 61b ArbGG",
  readOn: "2026-12-24",
  title: "Arbeitsgerichtsgesetz (ArbGG), § 61b Klage wegen Benachteiligung",
  url: `${LAWS}/arbgg/__61b.html`,
};

export const STGB_184I: OfficialText = {
  id: "stgb-184i",
  name: "§ 184i StGB",
  readOn: "2026-12-24",
  title: "Strafgesetzbuch (StGB), § 184i Sexuelle Belästigung",
  url: `${LAWS}/stgb/__184i.html`,
};

export const HILFETELEFON: OfficialText = {
  id: "hilfetelefon",
  name: "Das Hilfetelefon",
  readOn: "2026-12-24",
  title: "Hilfetelefon „Gewalt gegen Frauen“, 116 016",
  url: "https://www.hilfetelefon.de/",
};

export const AGG_REFORM: OfficialText = {
  id: "agg-reform-2026",
  name: "Antidiskriminierungsstelle zur AGG-Reform",
  readOn: "2026-12-24",
  title: "AGG-Reform: Schutz vor Diskriminierung in Deutschland wird verbessert",
  url: "https://www.antidiskriminierungsstelle.gov.de/SharedDocs/aktuelles/DE/2026/20261218_AGG_Reform.html",
};
