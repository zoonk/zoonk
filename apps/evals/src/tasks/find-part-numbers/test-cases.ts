import { type TestCase } from "@/lib/types";
import { type PartNumbersEvalInput } from "./generate";
import { type PartNumbersExpected } from "./task";

type PartNumbersCase = TestCase<PartNumbersExpected, PartNumbersEvalInput>;

const TYT = "Temel Yeterlilik Testi (TYT)";
const AYT = "Alan Yeterlilik Testleri (AYT)";

/**
 * Tables 1A and 1B of ÖSYM's 2025-YKS guide (pages 45–46), one cell per row as the PDF prints
 * them. The guide (https://dokuman.osym.gov.tr/pdfdokuman/2025/YKS/kilavuz11062025.pdf) takes
 * minutes to download, past the reading's fetch timeout, and its text layer joins a cell's stacked
 * counts into one number ("141313" for 14, 13 and 13).
 */
const YKS_TABLES = [
  "Tablo 1A TYT’deki Testler ve Kapsamları",
  "| | Testlerin Kapsamı | Soru Sayısı |",
  "| Türkçe Testi | Türkçeyi doğru kullanma, okuduğunu anlama ve yorumlama, kelime hazinesi, temel cümle bilgisi ve imla kurallarını kullanma becerilerini ölçmeye yönelik sorular | 40 |",
  "| Sosyal Bilimler Testi | Tarih, Coğrafya, Din Kültürü ve Ahlak Bilgisi, Felsefe alanlarındaki temel kavram ve ilkeleri kullanma becerilerini ölçmeye yönelik sorular | |",
  "| | Tarih | 5 |",
  "| | Coğrafya | 5 |",
  "| | Felsefe | 5 |",
  "| | Din Kültürü ve Ahlak Bilgisi (veya ilave Felsefe soruları) | 5 |",
  "| Temel Matematik Testi | Temel Matematik kavramlarını kullanma ve bu kavramları kullanarak işlem yapma, temel matematiksel ilişkilerden yararlanarak soyut işlemler yapma, temel matematik prensiplerini ve işlemlerini gündelik hayatta uygulama becerilerini ölçmeye yönelik sorular | 40 |",
  "| Fen Bilimleri Testi | Biyoloji, Fizik ve Kimya alanlarındaki temel kavram ve ilkeleri kullanma becerilerini ölçmeye yönelik sorular | |",
  "| | Fizik | 7 |",
  "| | Kimya | 7 |",
  "| | Biyoloji | 6 |",
  "Tablo 1B YKS’deki Testler ve Soru Sayıları",
  "| | Testler | Soru Sayısı |",
  "| Temel Yeterlilik Testi (TYT) | Türkçe Testi | 40 |",
  "| | Sosyal Bilimler Testi: Tarih | 5 |",
  "| | Coğrafya | 5 |",
  "| | Felsefe | 5 |",
  "| | Din Kültürü ve Ahlak Bilgisi (veya ilave Felsefe soruları) | 5 |",
  "| | Temel Matematik Testi | 40 |",
  "| | Fen Bilimleri Testi: Fizik | 7 |",
  "| | Kimya | 7 |",
  "| | Biyoloji | 6 |",
  "| Alan Yeterlilik Testleri (AYT) | Türk Dili ve Edebiyatı-Sosyal Bilimler-1 Testi: Türk Dili ve Edebiyatı | 24 |",
  "| | Tarih-1 | 10 |",
  "| | Coğrafya-1* | 6 |",
  "| | Sosyal Bilimler-2 Testi: Tarih-2 | 11 |",
  "| | Coğrafya-2 | 11 |",
  "| | Felsefe Grubu (Felsefe, Psikoloji, Sosyoloji, Mantık) | 12 |",
  "| | Din Kültürü ve Ahlak Bilgisi (veya ilave Felsefe Grubu soruları) | 6 |",
  "| | Matematik Testi | 40 |",
  "| | Fen Bilimleri Testi: Fizik | 14 |",
  "| | Kimya | 13 |",
  "| | Biyoloji | 13 |",
  "| Yabancı Dil Testi (YDT) | Yabancı Dil Testi | 80 |",
].join("\n");

const UNESP_MANUAL = {
  title: "Vestibular Unesp 2026 – Manual do Candidato",
  url: "https://vestibular.unesp.br/Home/manualdocandidato/vestibular-unesp-2026----manual-do-candidato.pdf",
};

const UNESP_FIRST = "Prova de Conhecimentos Gerais (1ª fase)";
const UNESP_SECOND = "Prova de Conhecimentos Específicos e Redação (2ª fase)";

/** An invented notice: the written paper gives each subject its own questions and marks. */
const TWO_PAPERS_NOTICE = [
  "NATIONAL SCIENCE CERTIFICATE – EXAMINATION REGULATIONS 2027",
  "4. The examination has two papers, and the final grade adds Paper 1 and Paper 2 with equal weight.",
  "4.1 Paper 1 (Objective): 60 multiple-choice questions of one mark each.",
  "| Subject | Questions |",
  "| Physics | 20 |",
  "| Chemistry | 20 |",
  "| Biology | 20 |",
  "4.2 Paper 2 (Written): 10 structured questions worth 100 marks in total.",
  "| Subject | Questions | Marks |",
  "| Physics | 4 | 40 |",
  "| Chemistry | 3 | 30 |",
  "| Biology | 3 | 30 |",
].join("\n");

export const TEST_CASES: PartNumbersCase[] = [
  {
    expected: {
      Biyoloji: {
        [AYT]: { maxPoints: null, questions: 13 },
        [TYT]: { maxPoints: null, questions: 6 },
      },
      Fizik: {
        [AYT]: { maxPoints: null, questions: 14 },
        [TYT]: { maxPoints: null, questions: 7 },
      },
      Kimya: {
        [AYT]: { maxPoints: null, questions: 13 },
        [TYT]: { maxPoints: null, questions: 7 },
      },
    },
    id: "tr-yks-2025-ayt-science",
    language: "tr",
    userInput: {
      documents: [
        { text: YKS_TABLES, title: "2025 Yükseköğretim Kurumları Sınavı (YKS) Kılavuzu" },
      ],
      exam: "Yükseköğretim Kurumları Sınavı (YKS) 2025, SAY",
      language: "tr",
      subjects: [
        { group: TYT, name: "Fizik", otherGroups: [AYT], questions: 7 },
        { group: TYT, name: "Kimya", otherGroups: [AYT], questions: 7 },
        { group: TYT, name: "Biyoloji", otherGroups: [AYT], questions: 6 },
      ],
    },
  },
  {
    expected: {
      "Linguagens e suas Tecnologias": { [UNESP_SECOND]: { maxPoints: null, questions: 12 } },
    },
    id: "pt-unesp-2026-second-phase",
    language: "pt",
    userInput: {
      documents: [UNESP_MANUAL],
      exam: "Vestibular Unesp 2026",
      language: "pt",
      ownTests: ["Redação"],
      subjects: [
        {
          group: UNESP_FIRST,
          name: "Linguagens e suas Tecnologias",
          otherGroups: [UNESP_SECOND],
          questions: null,
          shortName: "Linguagens",
        },
        {
          group: UNESP_FIRST,
          name: "Ciências Humanas e Sociais Aplicadas",
          otherGroups: [UNESP_SECOND],
          questions: null,
          shortName: "Ciências Humanas",
        },
        {
          group: UNESP_FIRST,
          name: "Ciências da Natureza e suas Tecnologias",
          otherGroups: [UNESP_SECOND],
          questions: null,
          shortName: "Ciências da Natureza",
        },
        {
          group: UNESP_FIRST,
          name: "Matemática e suas Tecnologias",
          otherGroups: [UNESP_SECOND],
          questions: null,
          shortName: "Matemática",
        },
        { group: UNESP_SECOND, name: "Redação", questions: null },
      ],
    },
  },
  {
    expected: {
      Biology: {
        "Paper 1": { maxPoints: null, questions: 20 },
        "Paper 2": { maxPoints: 30, questions: 3 },
      },
      Chemistry: {
        "Paper 1": { maxPoints: null, questions: 20 },
        "Paper 2": { maxPoints: 30, questions: 3 },
      },
      Physics: {
        "Paper 1": { maxPoints: null, questions: 20 },
        "Paper 2": { maxPoints: 40, questions: 4 },
      },
    },
    id: "en-two-papers-written-marks",
    language: "en",
    userInput: {
      documents: [
        { text: TWO_PAPERS_NOTICE, title: "National Science Certificate regulations 2027" },
      ],
      exam: "National Science Certificate 2027",
      language: "en",
      subjects: ["Physics", "Chemistry", "Biology"].map((name) => ({
        group: "Paper 1",
        name,
        otherGroups: ["Paper 2"],
        questions: 20,
      })),
    },
  },
];
