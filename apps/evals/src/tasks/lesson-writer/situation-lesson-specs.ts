import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type WriteLessonDraftParams } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";

type SituationLesson = Pick<
  WriteLessonDraftParams,
  "chapterTitle" | "courseTitle" | "language" | "level"
> & { spec: LessonSpec };

/**
 * Situation plans the pipeline wrote on 18 Dec 2026 for the web walk's design and law cases, as the
 * first write reads them (every template screen as its reading screen).
 */
export const SITUATION_LESSONS: Record<"en-design-poster" | "pt-law-interrupcao", SituationLesson> =
  {
    "en-design-poster": {
      chapterTitle: "Visual composition",
      courseTitle: "Graphic Design",
      language: "en",
      level: "beginner",
      spec: {
        canDo: "Make the main message stand out before the supporting details",
        description:
          "Use size, color, and position to give important information priority in a design.",
        estimatedMinutes: 4,
        screens: [
          {
            activityTemplate: null,
            brief:
              "Introduce a window poster that tells people walking past what they can attend: Ink Nest is the organizer, Print Swap is the event, and May 16, 2–4 p.m. is the time. Draw a white 320 × 200 poster with left-aligned dark text at x=24: INK NEST at y=40, size 26; Print Swap at y=94, size 16; May 16 • 2–4 p.m. at y=146, size 12; keep this context preview fixed.",
            decision: null,
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "State the job: people passing the window need to notice the event name before the organizer. Explain that the next screen lets you change only the event name’s text size, from 12 to 36; the wording, colors, and positions stay fixed.",
            decision: null,
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Instruction: “Make the event name stand out.” Reuse the context poster with shapes and one event-size slider, 12–36 in steps of 4, initially 16; every item stays inside the frame. The tempting move leaves Print Swap smaller than INK NEST; the sound move makes it larger; give a computed consequence showing the chosen size and its difference from the organizer’s fixed size of 26, alongside the learner’s actual drawing, with no score or claim about measured viewer behavior.",
            decision: null,
            kind: "decision",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Explain that larger text usually attracts attention before smaller text, so making Print Swap size 32 gives it priority over the size-26 organizer. Name this intended order of attention visual hierarchy; compare the starting poster with this size-only revision.",
            decision: 2,
            kind: "explanation",
            skills: [0],
            visual:
              "Two white posters labeled 1 and 2, each 320 × 200 with dark, left-aligned text at x=24: INK NEST at y=40, size 26; Print Swap at y=94, size 16 in poster 1 and size 32 in poster 2; May 16 • 2–4 p.m. at y=146, size 12 in both.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Explain that one differently colored line can also attract attention: show Print Swap in blue while the organizer and time remain dark gray. Use a fixed shapes preview of the same poster with Print Swap size 32; describe color as another cue, not a guarantee of what every viewer reads first.",
            decision: 2,
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Explain that position can support the intended order: placing Print Swap at the top gives readers a natural starting point on this English-language poster. Compare two versions with identical sizes and colors, changing only whether the organizer or event occupies the top position.",
            decision: 2,
            kind: "explanation",
            skills: [0],
            visual:
              "Two white 320 × 200 posters labeled 1 and 2; both have blue Print Swap at size 32, dark-gray INK NEST at size 26, and dark-gray May 16 • 2–4 p.m. at size 12, all left-aligned at x=24. Poster 1 places INK NEST at y=40 and Print Swap at y=94; poster 2 places Print Swap at y=40 and INK NEST at y=94; both place the time at y=146.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Instruction: “Make the event name stand out.” Reopen the original dark-text poster with the learner’s last event-size setting marked; change only that size and compare the previous and revised drawings and size differences side by side, without changing the case’s colors or positions.",
            decision: 2,
            kind: "wayBack",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Instruction: “Give the main message priority.” Complete “First identify [what viewers need first / the organizer’s name], then give that information [the strongest emphasis / the same emphasis as every detail]”; accept only the first choice in each slot, explaining that the organizer can lead when it is actually the viewer’s priority. Run the completed rule on a fresh library notice whose stated first priority is Find Your Next Read, identifying that line rather than the organizer, Maple Room Library, as the one to emphasize.",
            decision: null,
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Ask which food-drive poster better serves a brief that says viewers must first notice what to bring: “Poster 1” or “Poster 2”; correct is Poster 2. Include Poster 1 as the tempting choice because its organizer looks prominent and polished, but explain that emphasis must follow the viewer’s information need.",
            decision: null,
            kind: "check",
            skills: [0],
            visual:
              "Two white 320 × 200 posters labeled 1 and 2. Poster 1 shows blue HELPING HANDS at x=24, y=40, size 28; dark-gray Bring canned food at x=24, y=94, size 16; and dark-gray Saturday • 10 a.m. at x=24, y=146, size 12. Poster 2 shows blue Bring canned food at x=24, y=40, size 28; dark-gray HELPING HANDS at x=24, y=94, size 16; and the same time at x=24, y=146, size 12.",
            visualKind: "picture",
          },
          {
            activityTemplate: null,
            brief:
              "Instruction: “Make the deadline stand out.” For a makerspace’s application notice, viewers must notice Apply by June 8 first; draw a white 320 × 200 notice with dark text at x=24: Apply by June 8 at y=40, initially size 16; MAKER GRANTS at y=94, fixed size 24; and Details at the front desk at y=146, fixed size 12. Let the learner produce the revision with a deadline-size slider from 12 to 32 in steps of 4; grade a size greater than 24, accepting both 28 and 32, and include feedback for making the deadline equal to rather than larger than the program name.",
            decision: null,
            kind: "application",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
        ],
        situation: {
          goal: "Make the event name stand out",
          role: "You design a window poster for Ink Nest’s Print Swap.",
          stakes:
            "People walking past need to notice what the event is before reading who organized it.",
        },
        skills: [
          {
            description:
              "Give the information viewers need first stronger visual emphasis than supporting information.",
            example:
              "Make Print Swap size 32 while its organizer stays size 26, so the event name has stronger emphasis.",
            hard: false,
            name: "Create visual hierarchy",
            topic: "Visual hierarchy",
            useCase:
              "Design posters, notices, and screens that help viewers find the main message quickly.",
          },
        ],
        title: "Visual hierarchy",
      },
    },
    "pt-law-interrupcao": {
      chapterTitle: "Serviços públicos e delegação",
      courseTitle: "Direito Administrativo",
      language: "pt",
      level: "intermediate",
      spec: {
        canDo: "Avaliar se uma interrupção atende às condições previstas em lei",
        description:
          "A continuidade dos serviços públicos e suas exceções legais orientam a análise de interrupções emergenciais, técnicas ou por falta de pagamento.",
        estimatedMinutes: 5,
        screens: [
          {
            activityTemplate: null,
            brief:
              "Você analisa pedidos de interrupção de uma prestadora de energia elétrica; sua orientação informa a equipe responsável pelo atendimento aos usuários. O pedido relata cabos energizados expostos, com risco imediato às pessoas: a equipe propõe desligar o trecho agora, mas ainda não avisou os usuários.",
            decision: null,
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Título: “Indique como tratar o pedido”; escolhas não pontuadas: recomendar o desligamento imediato ou recomendar aguardar o aviso aos usuários. Consequências quoted: a primeira recomenda interromper sem aviso diante da emergência; a segunda condiciona a intervenção ao aviso, dispensável nessa hipótese — ambas acompanhadas de “A interrupção em situação de emergência não caracteriza descontinuidade do serviço”, com fonte no art. 6º, § 3º, da Lei nº 8.987/1995 e limite à hipótese emergencial, sem prever acidentes ou responsabilidade.",
            decision: null,
            kind: "decision",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Como fechar um registro para conter um vazamento, interromper pode proteger quem usa o serviço: diante dos cabos expostos, a emergência admite interrupção sem aviso prévio. Isso não caracteriza quebra da continuidade, a exigência de manter a prestação do serviço, conforme o art. 6º, § 3º, da Lei nº 8.987/1995.",
            decision: 1,
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Fora de emergência, uma interrupção por razões técnicas ou de segurança das instalações exige aviso prévio aos usuários. A troca programada de um cabo desgastado, sem risco imediato, exemplifica essa hipótese do art. 6º, § 3º, I, da Lei nº 8.987/1995: o motivo técnico não dispensa o aviso.",
            decision: 1,
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Título: “Indique como tratar o pedido”; reabrir o caso dos cabos expostos com a escolha anterior marcada e permitir trocar apenas a recomendação. Comparar lado a lado as duas consequências jurídicas citadas, mantendo os mesmos fatos e sem atribuir nota.",
            decision: 1,
            kind: "wayBack",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "A falta de pagamento, chamada inadimplemento, pode fundamentar a interrupção após aviso prévio, considerado o interesse da coletividade. Uma conta vencida não basta, por si só, para justificar o corte: o art. 6º, § 3º, II, da Lei nº 8.987/1995 exige essas condições.",
            decision: null,
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Mesmo com as demais condições atendidas, o corte por falta de pagamento não pode começar na sexta-feira, no sábado, no domingo, em feriado ou na véspera de feriado, conforme o art. 6º, § 4º, da Lei nº 8.987/1995. A restrição trata do início desse corte: não proíbe toda interrupção nesses dias nem determina, por si só, religação na sexta-feira.",
            decision: null,
            kind: "explanation",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Mostrar a análise de um corte residencial por conta vencida, proposto para segunda-feira, sem feriado nesse dia ou no seguinte, com aviso prévio e consideração do interesse coletivo registrados. Revelar quatro passos: identificar o inadimplemento; conferir o aviso; conferir a consideração do interesse coletivo; verificar que o dia não é vedado — conclusão limitada ao atendimento dos requisitos do art. 6º, §§ 3º, II, e 4º, sem substituir normas setoriais ou contratuais.",
            decision: null,
            kind: "workedExample",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Título: “Indique como tratar o pedido”; completar “Fora de emergência, o corte por falta de pagamento exige…” com chips para aviso prévio, consideração do interesse coletivo e início fora dos dias vedados, usando distratores que dispensem uma dessas condições. Executar a regra em caso novo: corte previsto para terça-feira comum, interesse coletivo considerado, mas sem aviso; mostrar que a exigência de aviso não foi atendida, com base no art. 6º, § 3º, II, da Lei nº 8.987/1995.",
            decision: null,
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Título: “Indique como tratar o pedido”; julgar: “Uma manutenção técnica programada para sexta-feira, com aviso prévio, é proibida pelo § 4º apenas por ocorrer nesse dia”. Gabarito: errado, pois a vedação de início na sexta-feira é específica da falta de pagamento; explorar a confusão de estendê-la a qualquer interrupção.",
            decision: null,
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Título: “Indique como tratar o pedido”; julgar: “Se o corte por falta de pagamento começou numa quinta-feira permitida, o § 4º, isoladamente, não exige religação na sexta-feira”. Gabarito: certo; incluir a tentação de confundir proibição de iniciar com proibição de permanecer interrompido, sem afirmar que outras regras permitem manter o corte.",
            decision: null,
            kind: "check",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
          {
            activityTemplate: null,
            brief:
              "Título: “Indique como tratar o pedido”; chega uma solicitação de corte por falta de pagamento para quinta-feira, com aviso prévio e interesse coletivo considerado, mas sexta-feira será feriado: o pedido pode ser encaminhado como atendendo aos requisitos estudados? Opções: “Encaminhar o pedido” ou “Devolver para reagendamento”; correta: devolver, pois quinta-feira é véspera de feriado, mesmo sendo dia útil — análise limitada ao art. 6º, §§ 3º, II, e 4º, da Lei nº 8.987/1995.",
            decision: null,
            kind: "application",
            skills: [0],
            visual: null,
            visualKind: "none",
          },
        ],
        situation: {
          goal: "Indique como tratar o pedido",
          role: "Você analisa pedidos de interrupção em uma prestadora de energia elétrica.",
          stakes:
            "Sua orientação informa a equipe responsável sobre as condições legais aplicáveis à interrupção solicitada.",
        },
        skills: [
          {
            description:
              "Avaliar o fundamento e as condições legais de uma interrupção, distinguindo emergência, razões técnicas ou de segurança e falta de pagamento.",
            example:
              "Um corte por falta de pagamento não pode começar na sexta-feira, ainda que tenha havido aviso prévio.",
            hard: true,
            name: "Avaliar interrupções de serviços públicos",
            topic: "Continuidade dos serviços públicos",
            useCase:
              "Analisar pedidos de interrupção e identificar quais condições legais precisam ser verificadas antes do encaminhamento à equipe responsável.",
          },
        ],
        title: "Continuidade dos serviços públicos e interrupções",
      },
    },
  };
