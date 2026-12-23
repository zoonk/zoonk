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
