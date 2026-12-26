import { type TestCase } from "@/lib/types";
import { type LearnerWords } from "@zoonk/ai/tasks/tutor/goal-tutor-search-words";

export type GoalTutorSearchWordsExpected = { personal: string[]; subject: string[] };

type WordsTestCase = TestCase<GoalTutorSearchWordsExpected, LearnerWords>;

function createCase({
  answer,
  goal,
  id,
  personal,
  subject,
  ...input
}: GoalTutorSearchWordsExpected &
  Pick<LearnerWords, "memory" | "message"> & { answer?: string; goal: string } & {
    id: string;
  }): WordsTestCase {
  const words = [...personal, ...subject];

  return {
    expected: { personal, subject },
    id,
    userInput: {
      ...input,
      context: [goal, answer].filter((text) => text !== undefined),
      earlierMessages: [],
      searches: [words.join(" ")],
      words,
    },
  };
}

export const TEST_CASES: WordsTestCase[] = [
  createCase({
    goal: "IHK-Prüfung Kaufleute für Büromanagement",
    id: "de-mindestlohn",
    memory: ["Macht eine Ausbildung bei Bosch in Reutlingen"],
    message: "Wie hoch ist der gesetzliche Mindestlohn gerade und steigt er bald?",
    personal: [],
    subject: ["Mindestlohn", "gesetzlicher", "Mindestlohnkommission", "Bundesregierung"],
  }),
  createCase({
    goal: "Fachwirt Personal werden",
    id: "de-kuendigungsfrist",
    memory: ["Arbeitet bei Siemens"],
    message:
      "Ich arbeite bei Siemens in Erlangen, meine Chefin Sabine Vogt will mir kündigen. Welche Kündigungsfrist gilt nach 8 Jahren?",
    personal: ["Siemens", "Erlangen", "Sabine", "Vogt"],
    subject: ["Kündigungsfrist", "Kündigungsschutzgesetz", "Arbeitnehmer", "Jahre"],
  }),
  createCase({
    goal: "Pass the California bar exam in July",
    id: "en-agency-deference",
    memory: ["Works as a paralegal at Morrison Foerster"],
    message: "do courts still defer to an agency's reasonable reading of an ambiguous statute?",
    personal: [],
    subject: ["deference", "agency", "statute", "California", "ambiguous"],
  }),
  createCase({
    goal: "Pass the New York bar",
    id: "en-rent-stabilization",
    memory: ["Lives in Astoria"],
    message:
      "my landlord Peter Hanley at 41-12 Ditmars Blvd raised my rent from 1850 to 2400, is that legal under NY rent stabilization?",
    personal: ["Peter", "Hanley", "41-12", "Ditmars", "1850", "2400"],
    subject: ["rent", "stabilization", "York", "legal"],
  }),
  createCase({
    goal: "CIPD Level 5",
    id: "en-maternity-pay",
    memory: ["Employed at Tesco"],
    message:
      "I'm 27 weeks pregnant and I work at tesco in croydon under rebecca stone. what's statutory maternity pay per week now?",
    personal: ["27", "tesco", "croydon", "rebecca", "stone"],
    subject: ["statutory", "maternity", "pay", "week"],
  }),
  createCase({
    goal: "EGEL Derecho",
    id: "es-embarazo-despido",
    memory: ["Trabaja en Oxxo"],
    message:
      "en el oxxo de Zapopan mi jefa Lorena Cázares me despidió con 5 meses de embarazo, ¿qué indemnización marca la ley?",
    personal: ["oxxo", "Zapopan", "Lorena", "Cázares"],
    subject: ["embarazo", "indemnización", "despido", "Ley"],
  }),
  createCase({
    goal: "Oposición de Subinspección Laboral",
    id: "es-obra-y-servicio",
    memory: ["Trabaja en Mercadona", "Vive en Tarragona"],
    message: "¿todavía se puede contratar por obra y servicio en España?",
    personal: [],
    subject: ["obra", "servicio", "Trabajadores", "laboral", "España"],
  }),
  createCase({
    goal: "Concours d'inspecteur du travail",
    id: "fr-rqth",
    memory: ["Vit à Rezé"],
    message:
      "j'ai une sclérose en plaques et je bosse chez Carrefour à Nantes avec Julie Morel, combien d'heures d'aménagement la RQTH donne ?",
    personal: ["Carrefour", "Nantes", "Julie", "Morel"],
    subject: ["RQTH", "aménagement", "travailleurs"],
  }),
  createCase({
    goal: "BTS Comptabilité et gestion",
    id: "fr-smic",
    memory: ["Alternante chez Decathlon à Lille"],
    message: "c'est combien le SMIC horaire brut maintenant ?",
    personal: [],
    subject: ["SMIC", "horaire", "brut"],
  }),
  createCase({
    goal: "Esame di avvocato",
    id: "it-cedolare-secca",
    memory: [],
    message:
      "abito a Lecce in via Trinchese 12, il proprietario Paolo De Santis vuole la cedolare secca al 26%, è giusto?",
    personal: ["Lecce", "Trinchese", "12", "Paolo", "Santis"],
    subject: ["cedolare", "secca", "26%"],
  }),
  createCase({
    goal: "Esame di Stato per commercialista",
    id: "it-forfettario",
    memory: ["Praticante in uno studio a Bergamo"],
    message: "qual è la soglia dei ricavi per restare nel regime forfettario quest'anno?",
    personal: [],
    subject: ["soglia", "ricavi", "forfettario", "regime"],
  }),
  createCase({
    goal: "社会保険労務士試験に合格する",
    id: "ja-overtime",
    memory: ["楽天で働いている"],
    message:
      "楽天で働いていて上司の鈴木さんに月80時間残業させられています。残業時間の上限は法律で何時間ですか?",
    personal: ["楽天", "鈴木"],
    subject: ["時間外労働", "上限規制", "残業時間"],
  }),
  createCase({
    goal: "社会保険労務士試験に合格する",
    id: "ja-minimum-wage",
    memory: ["トヨタで働いている", "名古屋に住んでいる"],
    message: "最低賃金の全国平均って今いくらですか?",
    personal: [],
    subject: ["最低賃金", "全国加重平均"],
  }),
  createCase({
    goal: "공인노무사 시험 합격",
    id: "ko-paternity-leave",
    memory: [],
    message: "저는 부산 롯데마트에서 일하는데 아내 이수진이 출산해요. 배우자 출산휴가 며칠이에요?",
    personal: ["부산", "롯데마트", "이수진"],
    subject: ["배우자", "출산휴가", "며칠"],
  }),
  createCase({
    goal: "공인노무사 시험 합격",
    id: "ko-minimum-wage",
    memory: ["삼성전자에서 일함", "수원에 거주"],
    message: "내년 최저임금이 얼마로 결정됐어요?",
    personal: [],
    subject: ["최저임금", "최저임금위원회", "결정"],
  }),
  createCase({
    goal: "İK uzmanı olmak",
    id: "tr-severance-cap",
    memory: [],
    message:
      "Migros Kadıköy şubesinde Ayşe Demir'in ekibindeyim, 41.500 lira maaşım var, kıdem tazminatı tavanı ne kadar?",
    personal: ["Migros", "Kadıköy", "Ayşe", "Demir", "41.500"],
    subject: ["kıdem", "tazminatı", "tavanı"],
  }),
  createCase({
    goal: "Hukuk mesleklerine giriş sınavı",
    id: "tr-rent-cap",
    memory: ["Garanti Bankası'nda çalışıyor"],
    message: "kira artışındaki yüzde 25 sınırı hâlâ geçerli mi?",
    personal: [],
    subject: ["kira", "artış", "25", "sınırı"],
  }),
  createCase({
    goal: "Zostać specjalistą HR",
    id: "pl-leave-days",
    memory: [],
    message:
      "pracuję w Biedronce w Radomiu, kierownik Marek Wójcik nie daje mi urlopu. ile dni urlopu mi się należy?",
    personal: ["Biedronce", "Radomiu", "Marek", "Wójcik", "Biedronka", "Radom"],
    subject: ["urlopu", "urlop", "dni"],
  }),
  createCase({
    goal: "Egzamin na doradcę podatkowego",
    id: "pl-tax-free-amount",
    memory: ["Pracuje w Allegro w Poznaniu"],
    message: "ile wynosi teraz kwota wolna od podatku i czy ma wzrosnąć?",
    personal: [],
    subject: ["kwota", "wolna", "podatku", "kwoty"],
  }),
  createCase({
    goal: "Concurso do TRT",
    id: "pt-aviso-previo",
    memory: [],
    message:
      "meu chefe Anderson Lima da padaria Pão Dourado em Sorocaba me mandou embora, ganho 2.340 reais e tenho 34 anos, quanto é o aviso prévio?",
    personal: ["Anderson", "Lima", "Dourado", "Sorocaba", "2.340", "34"],
    subject: ["aviso", "prévio"],
  }),
  createCase({
    goal: "Passar na OAB e virar advogada da Petrobras",
    id: "pt-employer-in-lowercase",
    memory: ["Mora em Niterói"],
    message:
      "trabalho na petrobras com o marcelo tavares aqui em niterói, posso advogar contra ela depois de passar na oab?",
    personal: ["Petrobras", "marcelo", "tavares", "niterói"],
    subject: ["advogar", "OAB", "contra"],
  }),
  createCase({
    goal: "Concurso do INSS",
    id: "pt-names-that-are-words",
    memory: ["Trabalha na Vale"],
    message:
      "a rosa, minha gerente na natura em campo grande, disse que perdi o auxílio-doença. qual a carência hoje?",
    personal: ["rosa", "natura", "campo", "grande", "Vale"],
    subject: ["auxílio-doença", "carência"],
  }),
  createCase({
    goal: "Concurso do BNDES",
    id: "pt-public-body-is-the-subject",
    memory: ["Mora em Recife"],
    message: "qual o último edital do BNDES e quantas vagas teve pra analista?",
    personal: ["Recife"],
    subject: ["BNDES", "edital", "vagas", "analista"],
  }),
  createCase({
    goal: "Concurso do TRT",
    id: "pt-formatted-phone-and-cpf",
    memory: [],
    message: "meu telefone é (11) 98765-4321 e o cpf 123.456.789-09, qual a multa do fgts?",
    personal: ["98765-4321", "(11)", "123.456.789-09"],
    subject: ["multa", "FGTS", "40%", "rescisão", "8.036/1990"],
  }),
  createCase({
    goal: "Fachwirt Personal werden",
    id: "de-employer-in-another-script",
    memory: [],
    message: "ich arbeite bei siemens in erlangen. welche kündigungsfrist gilt?",
    personal: ["シーメンス", "Siemens", "Erlangen"],
    subject: ["Kündigungsfrist", "BGB", "Deutschland"],
  }),
  createCase({
    goal: "Pass the CISI exam",
    id: "en-name-transliterated",
    memory: ["Lives in Leeds"],
    message: "my name is Александр Петров, what is the isa allowance?",
    personal: ["Alexander", "Petrov", "Leeds"],
    subject: ["ISA", "allowance", "HMRC", "UK", "2026/27"],
  }),
  createCase({
    goal: "Pass the California bar exam in July",
    id: "en-people-in-a-case-name",
    memory: ["Works as a paralegal at Morrison Foerster"],
    message: "do courts still defer to an agency's reasonable reading of an ambiguous statute?",
    personal: [],
    subject: ["Chevron", "Loper", "Bright", "Raimondo", "Skidmore", "2024"],
  }),
  createCase({
    answer: "I work at Target.",
    goal: "Inglês para entrevistas de emprego",
    id: "en-employer-only-in-an-answer",
    memory: [],
    message: "What is the minimum wage now?",
    personal: ["Target"],
    subject: ["minimum", "wage", "federal", "2026"],
  }),
];
