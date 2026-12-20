import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type Job } from "./galleries.mts";
/* oxlint-disable no-await-in-loop -- Keep only one locale in flight on the capture machine. */
import { readCaptions } from "./words.mts";

type Description = Record<string, string>;

const words: Record<string, Description> = {
  de: {
    duel: "Nach der Frage zum Licht verliert der Trickser seine Krone. Es gibt Punkte für die Etappe.",
    earth: "Erdkruste und Erdmantel sind beschriftet. Die dritte Stelle ist ausgewählt.",
    exam: "Ein Diagramm zeigt den Anstieg von 400 auf 500 verkaufte Karten. Die Lösung erklärt die 25 %.",
    examPlan: "Der Matheplan fürs Abitur beginnt mit Diagrammen und Prozentrechnung.",
    feedback: "Die Auswertung zeigt, wie man auf Englisch höflich nach der Miete fragt.",
    intro: "Beim Übungsanruf geht es um eine Mietwohnung in London.",
    languagePlan: "Der Englischplan beginnt mit einer Taxifahrt.",
    lesson: "Auf der Klaviatur wird E zu Es. Der richtige c-Moll-Akkord ist markiert.",
    mock: "Bei laufender Uhr ist eine Antwort gewählt und die Frage zum Prüfen markiert.",
    notes: "Die hochgeladenen Mathe-Notizen werden dem Thema Prozentrechnung zugeordnet.",
    plan: "Aus dem Ziel, Algebra zu lernen, werden drei Lektionen. Die erste führt Variablen ein.",
    reply: "Aus englischen Wörtern entsteht die Antwort an den Taxifahrer.",
    result: "Zwei von drei Antworten sind richtig. Darunter stehen die Fragen.",
    retry: "Die Korrektur zeigt, warum die Verkaufszahlen um 25 % statt um 20 % gestiegen sind.",
    review: "Die Lösung erklärt, warum die Bevölkerung um 25 % statt um 20 % gewachsen ist.",
    speaking: "Im Übungsanruf auf Englisch geht es um Miete und Stromkosten.",
    tutor: "Der KI-Tutor erklärt die doppelten Linien zwischen Kohlenstoff und Sauerstoff.",
    work: "Die SQL-Abfrage zeigt die zwei Bestellungen über 50 Dollar.",
  },
  en: {
    duel: "The learner chooses an answer about light. The Trickster loses its crown and the learner earns Brain Power.",
    earth: "The learner labels Earth’s crust and mantle and selects spot three.",
    exam: "A bar chart shows ticket sales rising from 400 to 500. The learner selects 25% and checks the calculation.",
    examPlan:
      "A math plan for the SAT starts with percentages and builds up to successive changes.",
    feedback: "The call review suggests a politer way to ask about rent in Spanish.",
    intro:
      "A Spanish practice call opens with a task to ask Lucía about an apartment in Mexico City.",
    languagePlan: "A plan for speaking Spanish starts with hailing a taxi.",
    lesson: "The learner moves E to E-flat on a piano. The lesson confirms the C minor chord.",
    mock: "A timer counts down as the learner chooses an answer and flags a question for review.",
    notes: "Zoonk identifies percentages as the subject of a learner’s uploaded math notes.",
    plan: "A goal to learn algebra becomes three lessons, starting with variables.",
    reply: "The learner picks Spanish words to tell a taxi driver where to go.",
    result: "Two correct answers out of three, with a list of the questions.",
    retry: "The correction compares a 20% guess with the 25% increase in ticket sales.",
    review: "The review explains why a town’s population grew by 25% instead of 20%.",
    speaking: "A learner asks a Spanish-speaking AI landlord about rent and electricity.",
    tutor:
      "A learner asks why carbon dioxide has double lines. The tutor explains the shared electrons.",
    work: "A SQL query returns the two orders over $50.",
  },
  es: {
    duel: "Tras la pregunta sobre la luz, el Tramposo pierde la corona y el estudiante gana puntos.",
    earth: "La corteza y el manto ya tienen nombre. Falta la tercera capa de la Tierra.",
    exam: "Un gráfico muestra el aumento de 400 a 500 entradas vendidas. La respuesta explica el 25 %.",
    examPlan: "El plan de matemáticas empieza con gráficos y porcentajes.",
    feedback: "El repaso sugiere una forma más cortés de preguntar por el alquiler en inglés.",
    intro: "La llamada de práctica en inglés trata de alquilar una vivienda en Londres.",
    languagePlan: "El plan de inglés comienza con un viaje en taxi.",
    lesson: "Una tecla cambia de mi a mi bemol. La lección confirma el acorde de do menor.",
    mock: "El reloj sigue corriendo. Hay una respuesta elegida y una pregunta marcada para revisar.",
    notes: "Zoonk identifica los porcentajes como tema de los apuntes de matemáticas.",
    plan: "El objetivo de aprender álgebra se convierte en tres lecciones. La primera trata de variables.",
    reply: "La persona elige palabras en inglés para indicar su destino al taxista.",
    result: "Dos respuestas correctas de tres y una lista de las preguntas.",
    retry: "La corrección explica por qué las ventas subieron un 25 % en vez de un 20 %.",
    review: "La solución explica por qué la población creció un 25 % en vez de un 20 %.",
    speaking: "En una llamada en inglés, la persona pregunta por el alquiler y la luz.",
    tutor: "El tutor de IA explica las líneas dobles entre el carbono y el oxígeno.",
    work: "La consulta SQL muestra los dos pedidos que superan los 50 dólares.",
  },
  fr: {
    duel: "Après une question sur la lumière, le Farceur perd sa couronne et l’élève gagne des points.",
    earth:
      "La croûte et le manteau portent leur nom. La troisième couche de la Terre est sélectionnée.",
    exam: "Le graphique passe de 400 à 500 billets vendus. La réponse explique la hausse de 25 %.",
    examPlan: "Le plan de maths commence par les graphiques et les pourcentages.",
    feedback: "Le bilan propose une façon plus polie de demander le montant du loyer en anglais.",
    intro: "L’appel en anglais porte sur la location d’un appartement à Londres.",
    languagePlan: "Le programme d’anglais commence par un trajet en taxi.",
    lesson: "Le mi devient mi bémol au piano. La leçon confirme l’accord de do mineur.",
    mock: "Le temps défile. L’élève choisit une réponse et signale une question à revoir.",
    notes: "Zoonk repère le thème des pourcentages dans les notes de maths.",
    plan: "L’objectif d’apprendre l’algèbre donne trois leçons. La première porte sur les variables.",
    reply: "L’élève choisit les mots anglais pour indiquer sa destination au chauffeur de taxi.",
    result: "Deux bonnes réponses sur trois et la liste des questions.",
    retry: "La correction montre pourquoi les ventes ont augmenté de 25 % et non de 20 %.",
    review: "La correction explique pourquoi la population a augmenté de 25 % au lieu de 20 %.",
    speaking: "Au téléphone, l’élève pose des questions en anglais sur le loyer et l’électricité.",
    tutor: "Le tuteur IA explique les doubles traits entre le carbone et l’oxygène.",
    work: "La requête SQL affiche les deux commandes de plus de 50 $.",
  },
  it: {
    duel: "Dopo la domanda sulla luce il Briccone perde la corona e chi studia guadagna punti.",
    earth: "La crosta e il mantello hanno un nome. È selezionato il terzo strato della Terra.",
    exam: "Il grafico passa da 400 a 500 biglietti venduti. La soluzione spiega l’aumento del 25%.",
    examPlan: "Il piano di matematica per la maturità inizia con grafici e percentuali.",
    feedback: "Il riepilogo suggerisce come chiedere l’affitto in inglese con più cortesia.",
    intro: "La telefonata in inglese riguarda un appartamento in affitto a Londra.",
    languagePlan: "Il piano di inglese inizia con un viaggio in taxi.",
    lesson: "Sul piano il mi scende a mi bemolle. La lezione conferma l’accordo di do minore.",
    mock: "Il tempo scorre. Una risposta è selezionata e una domanda è segnata per il ripasso.",
    notes: "Zoonk riconosce le percentuali come argomento degli appunti di matematica.",
    plan: "L’obiettivo di imparare l’algebra diventa un piano di tre lezioni a partire dalle variabili.",
    reply: "Si scelgono parole inglesi per indicare al tassista la destinazione.",
    result: "Due risposte giuste su tre e l’elenco delle domande.",
    retry: "La correzione spiega perché le vendite sono salite del 25% e non del 20%.",
    review: "La spiegazione mostra perché la popolazione è cresciuta del 25% e non del 20%.",
    speaking: "Durante la telefonata in inglese si chiede il costo dell’affitto e della luce.",
    tutor: "Il tutor IA spiega le doppie linee tra carbonio e ossigeno.",
    work: "Per il concorso si sceglie la forma corretta «Qual è» e si legge la spiegazione.",
  },
  ja: {
    duel: "光の問題に答えるとトリックスターの王冠が落ち、ポイントを獲得します。",
    earth: "地球の断面図に地殻とマントルを当てはめ、3番目の場所を選んでいます。",
    exam: "図書館の利用者が240人から300人に増えたグラフで、増加率25％の計算を確認します。",
    examPlan: "共通テストの数学対策プランは棒グラフの読み方と増加率から始まります。",
    feedback: "通話の振り返りで家賃を英語で丁寧に尋ねる表現を学びます。",
    intro: "ロンドンで部屋を借りる場面の英語の通話練習を始めます。",
    languagePlan: "英語の学習プランはタクシーを呼ぶ場面から始まります。",
    lesson: "ピアノのミを半音下げると、Cマイナーの和音が正解になります。",
    mock: "模試の残り時間を見ながら答えを選び、見直したい問題に印を付けます。",
    notes: "数学のノートを読み込むと、パーセントが学習テーマとして表示されます。",
    plan: "代数を学びたいと入力すると、変数から始まる3つのレッスンが並びます。",
    reply: "英単語を選んでタクシーの運転手に行き先を伝えます。",
    result: "模試の3問中2問に正解し、問題の一覧が表示されます。",
    retry: "図書館の利用者の増加率が20％ではなく25％になる理由を確認します。",
    review: "町の人口の増加率が20％ではなく25％になる理由を確認します。",
    speaking: "英語の通話練習で家賃と電気代について尋ねます。",
    tutor: "二酸化炭素の図に線が2本ある理由をAIが電子対を使って説明します。",
    work: "英検の読解練習で、図書館が閉まる時刻を英文から読み取ります。",
  },
  ko: {
    duel: "빛에 관한 문제를 풀자 트릭스터가 왕관을 잃고 학습자가 점수를 얻어요.",
    earth: "지구 단면도에 지각과 맨틀을 넣고 세 번째 자리를 선택했어요.",
    exam: "표 판매량이 400장에서 500장으로 오른 그래프를 보고 증가율 25%를 확인해요.",
    examPlan: "수능 수학 학습 계획은 그래프 읽기와 증가율로 시작해요.",
    feedback: "통화 복습에서 월세를 영어로 더 정중하게 묻는 법을 익혀요.",
    intro: "런던에서 집을 구할 때 쓰는 영어로 통화 연습을 시작해요.",
    languagePlan: "영어 학습 계획은 택시를 부르는 상황으로 시작해요.",
    lesson: "피아노에서 미를 미♭으로 내리면 C단화음이 맞다고 알려 줘요.",
    mock: "모의시험 남은 시간을 보며 답을 선택하고 다시 볼 문제를 표시해요.",
    notes: "수학 필기를 올리면 백분율을 학습 주제로 찾아 줘요.",
    plan: "대수학을 배우고 싶다고 입력하면 변수부터 시작하는 세 개의 수업이 나와요.",
    reply: "영어 단어를 골라 택시 기사에게 목적지를 알려 줘요.",
    result: "모의시험 세 문제 중 두 문제를 맞히고 문제 목록을 확인해요.",
    retry: "표 판매량 증가율이 20%가 아니라 25%인 이유를 알아봐요.",
    review: "마을 인구가 20%가 아니라 25% 늘어난 이유를 확인해요.",
    speaking: "영어 통화 연습에서 집주인에게 월세와 전기료를 물어봐요.",
    tutor: "이산화탄소 그림에 선이 두 개인 이유를 AI 튜터가 전자쌍으로 설명해요.",
    work: "토익 독해 연습에서 영어 공지를 읽고 회의 시간이 바뀐 것을 찾아요.",
  },
  pl: {
    duel: "Po pytaniu o światło Spryciarz traci koronę, a osoba ucząca się zdobywa punkty.",
    earth: "Skorupa i płaszcz Ziemi są podpisane. Wybrano trzecie miejsce.",
    exam: "Wykres pokazuje wzrost sprzedaży biletów z 400 do 500. Rozwiązanie wyjaśnia wynik 25%.",
    examPlan: "Plan nauki do matury zaczyna się od wykresów i procentów.",
    feedback: "Po rozmowie pojawia się uprzejmiejsze pytanie o czynsz po angielsku.",
    intro: "Ćwiczenie rozmowy po angielsku dotyczy wynajmu mieszkania w Londynie.",
    languagePlan: "Plan nauki angielskiego zaczyna się od jazdy taksówką.",
    lesson: "Na klawiaturze E zmienia się w Es. Lekcja potwierdza akord c-moll.",
    mock: "Zegar odlicza czas. Odpowiedź jest wybrana, a pytanie oznaczone do powtórki.",
    notes: "Zoonk rozpoznaje procenty jako temat notatek z matematyki.",
    plan: "Z celu nauki algebry powstają trzy lekcje. Pierwsza dotyczy zmiennych.",
    reply: "Z angielskich słów powstaje odpowiedź dla taksówkarza.",
    result: "Dwie poprawne odpowiedzi z trzech i lista pytań.",
    retry: "Poprawka pokazuje, dlaczego sprzedaż wzrosła o 25%, a nie o 20%.",
    review: "Wyjaśnienie pokazuje, dlaczego liczba ludności wzrosła o 25%, a nie o 20%.",
    speaking: "W rozmowie po angielsku padają pytania o czynsz i prąd.",
    tutor: "Korepetytor AI wyjaśnia podwójne kreski między węglem i tlenem.",
    work: "Zapytanie SQL pokazuje dwa zamówienia powyżej 50 dolarów.",
  },
  pt: {
    duel: "Depois da pergunta sobre a luz, o Pegadinha perde a coroa e a pessoa ganha pontos.",
    earth: "A crosta e o manto já têm nome. A terceira camada da Terra está selecionada.",
    exam: "O gráfico mostra a queda de 500 para 300 litros de água. A resposta explica a redução de 40%.",
    examPlan: "O plano de matemática para o Enem começa com gráficos e porcentagens.",
    feedback: "A revisão sugere como perguntar o valor do aluguel em inglês com mais educação.",
    intro: "A ligação de treino em inglês trata de um imóvel para alugar em Londres.",
    languagePlan: "O plano de inglês começa com uma corrida de táxi.",
    lesson: "A nota mi muda para mi bemol no piano. A aula confirma o acorde de dó menor.",
    mock: "O relógio marca o tempo restante. A pessoa escolhe uma resposta e marca a questão para revisar.",
    notes: "O Zoonk identifica as porcentagens como tema das anotações de matemática.",
    plan: "A meta de aprender álgebra vira três aulas, começando pelas variáveis.",
    reply: "A pessoa escolhe palavras em inglês para indicar o destino ao taxista.",
    result: "Duas respostas certas em três e a lista de questões.",
    retry: "A correção mostra por que o consumo de água caiu 40% em vez de 20%.",
    review: "A explicação mostra por que a população cresceu 25% em vez de 20%.",
    speaking: "Na ligação em inglês, a pessoa pergunta sobre o aluguel e a conta de luz.",
    tutor: "O tutor de IA explica as linhas duplas entre o carbono e o oxigênio.",
    work: "Na questão de concurso, a frase «Houve muitas inscrições» vem com uma explicação sobre o verbo haver.",
  },
  tr: {
    duel: "Işık sorusundan sonra Hilebaz tacını kaybediyor ve öğrenci puan kazanıyor.",
    earth: "Yer kabuğu ve manto adlandırılmış. Dünya’nın üçüncü katmanı seçili.",
    exam: "Grafikte bilet satışları 400’den 500’e çıkıyor. Çözüm %25 artışı açıklıyor.",
    examPlan: "YKS matematik planı, grafikleri okuma ve yüzde hesaplarıyla başlıyor.",
    feedback:
      "Konuşma değerlendirmesi kirayı İngilizce olarak daha kibar sormanın yolunu gösteriyor.",
    intro: "İngilizce konuşma alıştırması Londra’da ev kiralamakla ilgili.",
    languagePlan: "İngilizce planı taksi çağırma dersiyle başlıyor.",
    lesson: "Piyanoda Mi, Mi bemole iniyor. Ders, Do minör akorunu doğruluyor.",
    mock: "Süre işlerken bir yanıt seçiliyor ve soru tekrar bakılmak üzere işaretleniyor.",
    notes: "Zoonk, matematik notlarının konusunu yüzdeler olarak belirliyor.",
    plan: "Cebir öğrenme hedefi, değişkenlerle başlayan üç derse dönüşüyor.",
    reply: "Taksi şoförüne gidilecek yeri söylemek için İngilizce sözcükler seçiliyor.",
    result: "Üç yanıttan ikisi doğru. Altında soruların listesi var.",
    retry: "Düzeltme, satışların neden %20 yerine %25 arttığını gösteriyor.",
    review: "Açıklama, nüfusun neden %20 yerine %25 arttığını gösteriyor.",
    speaking: "İngilizce konuşma alıştırmasında ev sahibine kira ve elektrik soruluyor.",
    tutor: "Yapay zekâ öğretmeni, karbon ve oksijen arasındaki çift çizgileri açıklıyor.",
    work: "KPSS sorusunda 1200 başvuru ve 80 kadro için kadro başına 15 aday düşüyor.",
  },
};

const regional: Record<string, Description> = {
  "es-ES": {
    work: "En una pregunta de oposiciones se elige «Se prevén retrasos» y se repasa el verbo prever.",
  },
  "fr-FR": {
    work: "La réponse au concours explique l’accord du participe passé avec « les demandes ».",
  },
  "pt-PT": {
    exam: "O gráfico mostra a subida de 400 para 500 bilhetes vendidos. A solução explica o aumento de 25%.",
    examPlan: "O plano de matemática para os exames nacionais começa com gráficos e percentagens.",
    retry: "A correção mostra porque é que as vendas subiram 25% em vez de 20%.",
    work: "A consulta SQL devolve os dois pedidos acima de 50 dólares.",
  },
};

export async function describe(jobs: Job[], out: string) {
  const MAX_ALT_LENGTH = 140;

  const grouped = Map.groupBy(
    jobs.filter((job) => job.store === "play" && job.scene !== "feature"),
    (job) => join(out, job.store, job.market, job.listing),
  );

  for (const [folder, items] of grouped) {
    const lines = items.map(({ scene, source, market, canvas, file }) => {
      const locale = market.split("-")[0] ?? "";
      const description = regional[market]?.[scene] ?? words[locale]?.[scene];

      if (!description) {
        throw new Error(`Missing alt text for ${file}`);
      }

      const captions = readCaptions(join(source, locale), market);

      const extra = ["mock", "review", "result"].includes(scene) ? ` ${captions.plus?.[0]}.` : "";

      const text = description + extra;

      if (text.length > MAX_ALT_LENGTH) {
        throw new Error(`Long alt text for ${file}`);
      }

      return [canvas.id, file.split("/").at(-1), text].join("\t");
    });

    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, "alt-text.tsv"), ["device\tfile\talt", ...lines, ""].join("\n"));
  }
}
