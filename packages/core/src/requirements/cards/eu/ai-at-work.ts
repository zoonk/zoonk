/* oxlint-disable max-lines -- One law is one file, in every language it’s read in. */
import { type Requirement } from "../../requirement-contract";
import { NOT_READ, silent } from "../unsaid";
import { AI_ACT, AI_LITERACY_ANSWERS, GDPR } from "./texts";
import { UNION_LANGUAGES } from "./words";

const act = (article: string) => ({ article, text: AI_ACT.id });
const answers = (article: string) => ({ article, text: AI_LITERACY_ANSWERS.id });

const LITERACY = act("art. 4(1)");
const MINIMUM_CONTENT = answers("What should be the minimum content");

export const euAiAtWork: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [LITERACY, act("art. 3(56)"), MINIMUM_CONTENT],
      id: "what-ai-is",
      words: {
        de: "Was KI ist und wie sie arbeitet",
        en: "What AI is and how it works",
        es: "Qué es la IA y cómo funciona",
        fr: "Ce qu’est l’IA et comment elle fonctionne",
        it: "Che cos’è l’IA e come funziona",
        pl: "Czym jest AI i jak działa",
        pt: "O que é a IA e como funciona",
      },
    },
    {
      by: "lesson",
      from: [LITERACY, MINIMUM_CONTENT],
      id: "our-tools",
      words: {
        de: "Welche KI eure Firma nutzt, und wofür",
        en: "Which AI your company uses, and what for",
        es: "Qué IA usa la empresa, y para qué",
        fr: "Quelle IA l’entreprise utilise, et pour quoi faire",
        it: "Quale IA usa l’azienda, e per cosa",
        pl: "Jakiej AI używa firma i do czego",
        pt: "Que IA a empresa usa, e para quê",
      },
    },
    {
      by: "lesson",
      from: [
        LITERACY,
        MINIMUM_CONTENT,
        answers("Does a company, whose employees are using ChatGPT"),
      ],
      id: "risks",
      words: {
        de: "Was schiefgehen kann, etwa erfundene Antworten, und was du dagegen tust",
        en: "What can go wrong, such as made-up answers, and what to do about it",
        es: "Qué puede salir mal, como las respuestas inventadas, y qué hacer",
        fr: "Ce qui peut mal tourner, comme les réponses inventées, et que faire",
        it: "Che cosa può andare storto, come le risposte inventate, e che cosa fare",
        pl: "Co może pójść źle, na przykład zmyślone odpowiedzi, i co z tym zrobić",
        pt: "O que pode correr mal, como respostas inventadas, e o que fazer",
      },
    },
    {
      by: "lesson",
      from: [
        { article: "art. 5(1)(b), (c) and (f)", text: GDPR.id },
        { article: "art. 29", text: GDPR.id },
      ],
      id: "data",
      words: {
        de: "Welche Daten nicht in einen Prompt gehören",
        en: "Which data stays out of a prompt",
        es: "Qué datos no van en un prompt",
        fr: "Quelles données ne vont pas dans un prompt",
        it: "Quali dati restano fuori da un prompt",
        pl: "Jakich danych nie wpisywać do promptu",
        pt: "Que dados ficam fora de um prompt",
      },
    },
    {
      by: "lesson",
      from: [LITERACY, MINIMUM_CONTENT],
      id: "people-affected",
      words: {
        de: "Die Menschen, die das Ergebnis der KI betrifft",
        en: "The people an AI’s answer affects",
        es: "Las personas a las que afecta lo que dice una IA",
        fr: "Les personnes concernées par ce que répond une IA",
        it: "Le persone toccate da ciò che risponde un’IA",
        pl: "Ludzie, na których wpływa odpowiedź AI",
        pt: "As pessoas afetadas pelo que uma IA responde",
      },
    },
    {
      by: "lesson",
      from: [act("art. 5(1)")],
      id: "forbidden",
      words: {
        de: "Was mit KI verboten ist, etwa am Arbeitsplatz Gefühle aus Gesicht oder Stimme zu lesen, außer für Gesundheit oder Sicherheit, oder echte Menschen ohne ihr klares Ja nackt oder beim Sex darzustellen",
        en: "What nobody may do with AI, such as reading emotions at work from a face or a voice, unless it’s for health or safety, or making realistic nude or sex images of a real person without their clear yes",
        es: "Lo que está prohibido hacer con IA, como leer emociones en el trabajo por la cara o la voz, salvo por salud o seguridad, o crear imágenes realistas de una persona real desnuda o en actos sexuales sin su sí claro",
        fr: "Ce qui est interdit avec l’IA, comme lire les émotions au travail sur un visage ou dans une voix, sauf pour la santé ou la sécurité, ou créer des images réalistes d’une vraie personne nue ou dans un acte sexuel sans son accord clair",
        it: "Che cosa è vietato fare con l’IA, come leggere le emozioni sul lavoro dal volto o dalla voce, salvo per salute o sicurezza, o creare immagini realistiche di una persona vera nuda o in atti sessuali senza il suo chiaro sì",
        pl: "Czego nie wolno robić z AI, na przykład odczytywać w pracy emocji z twarzy lub głosu, chyba że dla zdrowia lub bezpieczeństwa, ani tworzyć realistycznych nagich lub seksualnych obrazów prawdziwej osoby bez jej wyraźnej zgody",
        pt: "O que é proibido fazer com IA, como ler emoções no trabalho pelo rosto ou pela voz, salvo por saúde ou segurança, ou criar imagens realistas de uma pessoa real nua ou em atos sexuais sem o seu sim claro",
      },
    },
    {
      by: "lesson",
      from: [act("art. 50(4) and (5)")],
      id: "say-its-ai",
      words: {
        de: "Wann du sagen musst, dass ein Bild, ein Video oder ein Text von KI ist",
        en: "When to say that a picture, a video or a text was made with AI",
        es: "Cuándo decir que una imagen, un vídeo o un texto se ha hecho con IA",
        fr: "Quand dire qu’une image, une vidéo ou un texte vient d’une IA",
        it: "Quando dire che un’immagine, un video o un testo è fatto con l’IA",
        pl: "Kiedy powiedzieć, że obraz, film lub tekst powstał z AI",
        pt: "Quando dizer que uma imagem, um vídeo ou um texto foi feito com IA",
      },
    },
    {
      by: "company",
      from: [LITERACY, MINIMUM_CONTENT],
      id: "fit",
      todo: {
        de: "Schulen, was zu euren Leuten und eurer KI passt",
        en: "Teach what fits your people and your AI",
        es: "Enseñar lo que encaja con tu gente y tu IA",
        fr: "Former selon vos équipes et votre IA",
        it: "Formare in base alle persone e alla vostra IA",
        pl: "Dopasować szkolenie do ludzi i do waszej AI",
        pt: "Ensinar o que combina com sua equipe e sua IA",
      },
      words: {
        de: "Eine Schulung, die zu dem passt, was die Leute schon wissen, und zu der KI, die sie nutzen",
        en: "Training that fits what people already know and the AI they use",
        es: "Una formación a la medida de lo que cada persona ya sabe y de la IA que usa",
        fr: "Une formation adaptée à ce que chacun sait déjà et à l’IA qu’il utilise",
        it: "Una formazione adatta a ciò che ognuno sa già e all’IA che usa",
        pl: "Szkolenie dopasowane do tego, co ludzie już wiedzą, i do AI, której używają",
        pt: "Uma formação de acordo com o que cada pessoa já sabe e com a IA que usa",
      },
    },
  ],
  asksMore: NOT_READ,
  basis: "law",
  before: [silent(AI_ACT)],
  check: [],
  cost: [
    {
      from: [act("art. 99(1)"), answers("What consequences could an organisation face")],
      kind: "says",
      words: {
        de: "Jedes Land legt eigene Strafen fest. Sie haben wir noch nicht gelesen.",
        en: "Each country sets its own penalties. We haven’t read them yet.",
        es: "Cada país fija sus sanciones. Aún no las hemos leído.",
        fr: "Chaque pays fixe ses sanctions. Nous ne les avons pas encore lues.",
        it: "Ogni Paese stabilisce le proprie sanzioni. Non le abbiamo ancora lette.",
        pl: "Każdy kraj ustala własne kary. Jeszcze ich nie przeczytaliśmy.",
        pt: "Cada país fixa as suas sanções. Ainda não as lemos.",
      },
    },
  ],
  groups: [
    {
      again: [silent(AI_ACT)],
      first: [silent(AI_ACT)],
      from: [
        LITERACY,
        answers("Which target group is in scope of article 4"),
        answers("Should any service provider"),
      ],
      holds: [silent(AI_ACT)],
      id: "them",
      lasts: [silent(AI_ACT)],
      starts: [silent(AI_ACT)],
      who: {
        de: "Wer bei der Arbeit KI nutzt, auch Externe",
        en: "Whoever uses AI at work, contractors included",
        es: "Quien usa IA en el trabajo, también personal externo",
        fr: "Toute personne qui utilise l’IA au travail, prestataires compris",
        it: "Chi usa l’IA al lavoro, collaboratori esterni compresi",
        pl: "Każdy, kto używa AI w pracy, także współpracownicy z zewnątrz",
        pt: "Quem usa IA no trabalho, incluindo prestadores de serviços",
      },
    },
  ],
  id: "eu-ai-at-work",
  languages: UNION_LANGUAGES,
  lessons: [
    {
      covers: ["what-ai-is"],
      title: {
        de: "Klingt sicher, stimmt nicht immer",
        en: "It sounds sure. It isn’t always right",
        es: "Suena segura, y a veces falla",
        fr: "Sûre d’elle, mais elle se trompe",
        it: "Sembra sicura, ma a volte sbaglia",
        pl: "Brzmi pewnie, ale czasem się myli",
        pt: "Parece segura, mas nem sempre acerta",
      },
    },
    {
      covers: ["our-tools", "fit"],
      title: {
        de: "Unsere KI, und wofür sie da ist",
        en: "Our AI, and what it’s for",
        es: "Nuestra IA, y para qué sirve",
        fr: "Notre IA, et à quoi elle sert",
        it: "La nostra IA, e a che cosa serve",
        pl: "Nasza AI i do czego służy",
        pt: "A nossa IA, e para que serve",
      },
    },
    {
      covers: ["risks"],
      title: {
        de: "Prüfen, bevor du es abschickst",
        en: "Check before you send",
        es: "Revisa antes de enviar",
        fr: "Vérifie avant d’envoyer",
        it: "Controlla prima di inviare",
        pl: "Sprawdź, zanim wyślesz",
        pt: "Confira antes de enviar",
      },
    },
    {
      covers: ["data"],
      title: {
        de: "Was nicht in den Prompt gehört",
        en: "What stays out of the prompt",
        es: "Lo que no va en el prompt",
        fr: "Ce qui ne va pas dans le prompt",
        it: "Che cosa resta fuori dal prompt",
        pl: "Czego nie wpisywać do promptu",
        pt: "O que fica fora do prompt",
      },
    },
    {
      covers: ["people-affected", "forbidden"],
      title: {
        de: "Wenn es um Menschen geht",
        en: "When it’s about people",
        es: "Cuando se trata de personas",
        fr: "Quand il s’agit de personnes",
        it: "Quando si tratta di persone",
        pl: "Gdy chodzi o ludzi",
        pt: "Quando se trata de pessoas",
      },
    },
    {
      covers: ["say-its-ai"],
      title: {
        de: "Sag, dass es von KI ist",
        en: "Say it was made with AI",
        es: "Di que se hizo con IA",
        fr: "Dis que ça vient d’une IA",
        it: "Di’ che è fatto con l’IA",
        pl: "Powiedz, że to zrobiła AI",
        pt: "Diga que foi feito com IA",
      },
    },
  ],
  name: {
    de: "KI bei der Arbeit",
    en: "AI at work",
    es: "IA en el trabajo",
    fr: "L’IA au travail",
    it: "IA al lavoro",
    pl: "AI w pracy",
    pt: "IA no trabalho",
  },
  needs: [
    {
      id: "aiTools",
      words: {
        de: "Welche KI-Tools ihr nutzt, und wofür",
        en: "Which AI tools people use, and what for",
        es: "Qué herramientas de IA se usan, y para qué",
        fr: "Quels outils d’IA sont utilisés, et pour quoi faire",
        it: "Quali strumenti di IA si usano, e per cosa",
        pl: "Jakich narzędzi AI używacie i do czego",
        pt: "Que ferramentas de IA as pessoas usam, e para quê",
      },
    },
    {
      id: "contacts",
      words: {
        de: "Wen man bei Fragen anspricht",
        en: "Who to ask when in doubt",
        es: "A quién preguntar en caso de duda",
        fr: "À qui demander en cas de doute",
        it: "A chi chiedere in caso di dubbio",
        pl: "Kogo pytać w razie wątpliwości",
        pt: "Com quem falar em caso de dúvida",
      },
    },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [
        answers("What should be the format of a mandatory AI training"),
        answers("Is an AI training mandatory for article 4"),
      ],
      kind: "says",
      words: {
        de: "Ja. Das Gesetz legt keine Form fest. Nur die Anleitung des Tools zu lesen reicht laut EU-Kommission oft nicht.",
        en: "Yes. The law sets no format. The European Commission says that only reading a tool’s instructions often isn’t enough.",
        es: "Sí. La ley no fija un formato. La Comisión Europea dice que leer solo las instrucciones de la herramienta muchas veces no basta.",
        fr: "Oui. La loi n’impose pas de format. Selon la Commission européenne, lire seulement le mode d’emploi de l’outil ne suffit souvent pas.",
        it: "Sì. La legge non fissa un formato. Per la Commissione europea, leggere solo le istruzioni dello strumento spesso non basta.",
        pl: "Tak. Prawo nie określa formy. Według Komisji Europejskiej samo przeczytanie instrukcji narzędzia często nie wystarcza.",
        pt: "Sim. A lei não define um formato. A Comissão Europeia diz que ler apenas as instruções da ferramenta muitas vezes não chega.",
      },
    },
  ],
  places: [{ country: "EU" }],
  proof: {
    keepFor: [silent(AI_ACT)],
    keeps: [
      {
        fields: [],
        from: [answers("Is there a certificate?")],
        kind: "says",
        words: {
          de: "Kein Zertifikat nötig. Laut EU-Kommission kann die Firma selbst festhalten, was geschult wurde.",
          en: "No certificate is needed. The European Commission says a company can keep its own record of the training.",
          es: "No hace falta un certificado. La Comisión Europea dice que la empresa puede llevar su propio registro.",
          fr: "Aucun certificat n’est nécessaire. Selon la Commission européenne, l’entreprise peut tenir son propre registre.",
          it: "Non serve un certificato. Per la Commissione europea l’azienda può tenere un proprio registro.",
          pl: "Certyfikat nie jest potrzebny. Według Komisji Europejskiej firma może prowadzić własny rejestr szkoleń.",
          pt: "Não é preciso um certificado. A Comissão Europeia diz que a empresa pode manter o seu próprio registo.",
        },
      },
    ],
  },
  subject: "aiAtWork",
  texts: [AI_ACT, AI_LITERACY_ANSWERS, GDPR],
  who: {
    from: [LITERACY, act("art. 3(4)")],
    words: {
      de: "Jede Firma, die KI einsetzt oder anbietet, egal wie groß. Sie muss etwas dafür tun, dass die Leute sich auskennen. Ein bestimmtes Niveau muss sie nicht garantieren, und Themen gibt das Gesetz nicht vor.",
      en: "Every company that uses or offers AI, of any size. It has to do something to help people understand AI, and doesn’t have to guarantee a level. The law lists no topics.",
      es: "Toda empresa que usa u ofrece IA, de cualquier tamaño. Tiene que ayudar a que su gente entienda la IA, sin garantizar un nivel. La ley no fija los temas.",
      fr: "Toute entreprise qui utilise ou propose de l’IA, quelle que soit sa taille. Elle doit aider les gens à comprendre l’IA, sans garantir un niveau. La loi ne fixe pas les sujets.",
      it: "Ogni azienda che usa o offre IA, di qualsiasi dimensione. Deve aiutare le persone a capire l’IA, senza garantire un livello. La legge non elenca gli argomenti.",
      pl: "Każda firma, która używa AI lub ją oferuje, bez względu na wielkość. Ma pomagać ludziom rozumieć AI, ale nie musi gwarantować poziomu. Prawo nie wymienia tematów.",
      pt: "Todas as empresas que usam ou oferecem IA, de qualquer dimensão. Têm de ajudar as pessoas a compreender a IA, sem que a lei exija um nível nem indique os temas.",
    },
  },
  work: ["ai"],
};
