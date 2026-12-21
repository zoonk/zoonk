import { type StoreMarket } from "./store-frames.ts";

export type StorePlan = { goal: string; title: string; lessons: readonly [string, string, string] };
type Market = {
  exam: readonly [string, string];
  examPlan: readonly [string, string];
  work: readonly [string, string];
  plan: StorePlan;
  practice: {
    subject: string;
    context: string;
    question: string;
    options: readonly [string, string, string];
    reason: string;
  } | null;
};

const samples = {
  "de-DE": {
    exam: ["Übe fürs", "Abitur"],
    examPlan: ["Dein Plan fürs", "Abitur"],
    plan: {
      goal: "fürs Abitur lernen",
      lessons: ["Diagramme lesen", "Werte vergleichen", "Prozentuale Änderung"],
      title: "Mathe fürs Abitur",
    },
    practice: null,
    work: ["Lerne SQL", "für den Beruf"],
  },
  "en-GB": {
    exam: ["Revise for", "GCSEs"],
    examPlan: ["Your GCSE", "study plan"],
    plan: {
      goal: "revise for GCSE Maths",
      lessons: ["Read a bar chart", "Compare two values", "Find the percentage rise"],
      title: "GCSE Maths",
    },
    practice: {
      context: "The gradient of a curve",
      options: ["5", "7", "10"],
      question: "If f(x) = x² + 3x, what is f′(2)?",
      reason: "f′(x) = 2x + 3, so f′(2) = 7.",
      subject: "Differentiation",
    },
    work: ["Prepare for", "A levels"],
  },
  "en-US": {
    exam: ["Get ready", "for the SAT"],
    examPlan: ["Your SAT", "study plan"],
    plan: {
      goal: "get ready for the SAT",
      lessons: ["Percent of a number", "Percent change", "Successive changes"],
      title: "SAT Math",
    },
    practice: null,
    work: ["Learn SQL", "for work"],
  },
  "es-419": {
    exam: ["Prepara tu", "examen de ingreso"],
    examPlan: ["Tu plan", "de admisión"],
    plan: {
      goal: "preparar mi examen de ingreso",
      lessons: ["Leer una gráfica", "Comparar datos", "Calcular porcentajes"],
      title: "Razonamiento matemático",
    },
    practice: null,
    work: ["Aprende SQL", "para el trabajo"],
  },
  "es-ES": {
    exam: ["Prepara", "la PAU"],
    examPlan: ["Tu plan para", "la PAU"],
    plan: {
      goal: "preparar la PAU",
      lessons: ["Leer un gráfico", "Comparar datos", "Calcular porcentajes"],
      title: "Matemáticas para la PAU",
    },
    practice: {
      context: "La oficina ha recibido varias solicitudes.",
      options: ["Se preveen retrasos.", "Se prevén retrasos.", "Se preven retrasos."],
      question: "¿Qué frase está bien escrita?",
      reason: "El verbo prever se conjuga como ver. La forma correcta es «prevén».",
      subject: "Ortografía",
    },
    work: ["Estudia para", "oposiciones"],
  },
  "es-MX": {
    exam: ["Prepárate para", "el EXANI-II"],
    examPlan: ["Tu plan para", "el EXANI-II"],
    plan: {
      goal: "estudiar para el EXANI-II",
      lessons: ["Leer una gráfica", "Comparar cantidades", "Calcular porcentajes"],
      title: "Pensamiento matemático",
    },
    practice: {
      context: "La lluvia cesó. Sin embargo, el partido se suspendió.",
      options: ["Una causa", "Un contraste", "Una conclusión"],
      question: "¿Qué expresa «sin embargo»?",
      reason: "El partido se canceló a pesar de que dejó de llover.",
      subject: "Comprensión lectora",
    },
    work: ["Estudia para", "la UNAM"],
  },
  "fr-CA": {
    exam: ["Prépare", "tes examens"],
    examPlan: ["Ton plan", "pour les examens"],
    plan: {
      goal: "réviser pour mes examens",
      lessons: ["Lire un diagramme", "Comparer deux valeurs", "Trouver le pourcentage"],
      title: "Mathématiques",
    },
    practice: null,
    work: ["Apprends SQL", "pour le travail"],
  },
  "fr-FR": {
    exam: ["Prépare", "le bac"],
    examPlan: ["Ton plan", "pour le bac"],
    plan: {
      goal: "préparer le bac",
      lessons: ["Lire un graphique", "Comparer deux valeurs", "Calculer une évolution"],
      title: "Maths au bac",
    },
    practice: {
      context: "La mairie a reçu trois demandes.",
      options: [
        "Les demandes ont été reçu.",
        "Les demandes ont été reçues.",
        "Les demandes ont été reçus.",
      ],
      question: "Quelle phrase est correcte ?",
      reason: "Avec être, le participe passé s’accorde avec le sujet « les demandes ».",
      subject: "Accord du participe passé",
    },
    work: ["Prépare", "un concours"],
  },
  it: {
    exam: ["Preparati", "alla maturità"],
    examPlan: ["Il tuo piano", "per la maturità"],
    plan: {
      goal: "prepararmi alla maturità",
      lessons: ["Leggere un grafico", "Confrontare i dati", "Calcolare una variazione"],
      title: "Matematica",
    },
    practice: {
      context: "Il comune ha ricevuto molte richieste.",
      options: ["Qual’è la scadenza?", "Qual è la scadenza?", "Quall’è la scadenza?"],
      question: "Quale frase è corretta?",
      reason: "Si scrive «qual è» senza apostrofo.",
      subject: "Grammatica",
    },
    work: ["Studia per", "i concorsi"],
  },
  ja: {
    exam: ["共通テストに", "備えよう"],
    examPlan: ["共通テストの", "学習プラン"],
    plan: {
      goal: "共通テストに備えたい",
      lessons: ["棒グラフを読む", "データを比べる", "増加率を求める"],
      title: "共通テストの数学",
    },
    practice: {
      context: "The library usually closes at six, but on Fridays it stays open two hours longer.",
      options: ["午後6時", "午後8時", "午後10時"],
      question: "金曜日の閉館時間は何時ですか？",
      reason: "通常の閉館時間の午後6時から2時間後なので、午後8時です。",
      subject: "英語の読解",
    },
    work: ["英検の対策を", "しよう"],
  },
  ko: {
    exam: ["수능", "준비하기"],
    examPlan: ["나만의", "수능 학습 계획"],
    plan: {
      goal: "수능 준비하기",
      lessons: ["그래프 읽기", "자료 비교하기", "증가율 구하기"],
      title: "수능 수학",
    },
    practice: {
      context:
        "The morning meeting has been moved from 9 a.m. to 11 a.m. The venue remains unchanged.",
      options: ["장소", "시간", "참석자"],
      question: "회의에서 달라진 것은 무엇인가요?",
      reason: "회의 시간이 오전 9시에서 11시로 바뀌었어요.",
      subject: "영어 독해",
    },
    work: ["토익", "준비하기"],
  },
  pl: {
    exam: ["Przygotuj się", "do matury"],
    examPlan: ["Twój plan", "do matury"],
    plan: {
      goal: "przygotować się do matury",
      lessons: ["Czytanie wykresu", "Porównanie danych", "Wzrost procentowy"],
      title: "Matematyka na maturze",
    },
    practice: null,
    work: ["Poznaj SQL", "do pracy"],
  },
  "pt-BR": {
    exam: ["Prepare-se", "para o Enem"],
    examPlan: ["Seu plano", "para o Enem"],
    plan: {
      goal: "estudar para o Enem",
      lessons: ["Ler um gráfico", "Calcular porcentagens", "Comparar consumos"],
      title: "Matemática no Enem",
    },
    practice: {
      context: "No edital, a comissão anuncia a abertura de 80 vagas.",
      options: [
        "Houveram muitas inscrições.",
        "Houve muitas inscrições.",
        "Existe muitas inscrições.",
      ],
      question: "Qual frase está de acordo com a norma-padrão?",
      reason: "Haver no sentido de existir não vai para o plural.",
      subject: "Concordância verbal",
    },
    work: ["Estude para", "concursos"],
  },
  "pt-PT": {
    exam: ["Prepara os", "exames nacionais"],
    examPlan: ["O teu plano", "para os exames"],
    plan: {
      goal: "preparar os exames nacionais",
      lessons: ["Interpretar gráficos", "Calcular percentagens", "Comparar vendas"],
      title: "Matemática",
    },
    practice: null,
    work: ["Aprende SQL", "para o trabalho"],
  },
  tr: {
    exam: ["YKS’ye", "hazırlan"],
    examPlan: ["YKS çalışma", "planın"],
    plan: {
      goal: "YKS’ye hazırlanmak",
      lessons: ["Grafik okuma", "Verileri karşılaştırma", "Yüzde değişimi hesaplama"],
      title: "YKS matematik",
    },
    practice: {
      context: "Bir kuruma 1200 kişi başvurdu. Kurum 80 kişi alacak.",
      options: ["12", "15", "20"],
      question: "Her kadroya kaç aday düşer?",
      reason: "1200 adayı 80 kadroya bölünce 15 bulunur.",
      subject: "Oran ve orantı",
    },
    work: ["KPSS’ye", "çalış"],
  },
} as const;
export const MARKET_SAMPLES: Record<StoreMarket, Market> = {
  ...samples,
  "it-IT": samples.it,
  "ja-JP": samples.ja,
  "ko-KR": samples.ko,
  "pl-PL": samples.pl,
  "tr-TR": samples.tr,
};
