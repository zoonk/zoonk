import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";

export const PRACTITIONER_LESSON_SPECS = {
  "pt-general-antiphospholipid": {
    canDo: "Indicar quando investigar SAF e quais exames solicitar",
    description:
      "Quando investigar síndrome antifosfolípide após perdas gestacionais e quais exames compõem a pesquisa inicial.",
    estimatedMinutes: 5,
    screens: [
      {
        activityTemplate: null,
        brief:
          "Uma paciente perde a segunda gestação antes de completar dez semanas, sem uma causa encontrada. É preciso esperar outra perda para investigar uma possível doença?",
        kind: "hook",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Na síndrome antifosfolípide, ou SAF, anticorpos contra componentes do próprio organismo se associam a problemas como perdas gestacionais. Uma perda isolada, porém, não demonstra essa síndrome.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Após duas perdas precoces sem causa conhecida, qual conduta é adequada: “Iniciar a pesquisa” ou “Aguardar uma terceira perda”? A primeira é correta; a segunda é tentadora por confundir investigação com critérios classificatórios.",
        kind: "guess",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "A pesquisa de anticorpos antifosfolípides pode começar após duas perdas gestacionais, conforme recomendações de investigação de perdas recorrentes. Duas perdas com sete e nove semanas já justificam essa avaliação.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Três perdas consecutivas antes de dez semanas integram um critério obstétrico clássico, após excluir causas anatômicas, hormonais e cromossômicas parentais. Esse critério de classificação não é uma exigência para começar a investigar.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Uma única morte fetal inexplicada a partir de dez semanas, com morfologia normal documentada, já justifica pesquisar SAF. Uma perda nessas condições com quatorze semanas não exige repetição.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Uma paciente teve uma única morte fetal inexplicada com doze semanas e morfologia normal documentada: investigar agora ou esperar outra perda? Correto: investigar agora; incluir como distrator a exigência de duas perdas em qualquer idade gestacional.",
        kind: "check",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Pressão alta grave da gestação, chamada pré-eclâmpsia grave, também pode motivar a pesquisa quando leva ao nascimento antes de 34 semanas. Um parto com 31 semanas por essa complicação é um exemplo.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Quando a placenta não sustenta adequadamente o bebê, há insuficiência placentária. Um nascimento antes de 34 semanas por essa condição, com bebê sem malformações, também integra os eventos obstétricos clássicos da SAF.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "O anticoagulante lúpico é pesquisado por testes de coagulação e faz parte da investigação inicial. Apesar do nome, um resultado positivo não significa que a paciente tenha lúpus.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Os anticorpos anticardiolipina também fazem parte da investigação inicial. No pedido de uma paciente com perdas recorrentes, esse exame deve acompanhar o anticoagulante lúpico.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Um nascimento com 35 semanas por pré-eclâmpsia grave preenche o critério clássico de nascimento antes de 34 semanas? Correto: não; o erro tentador é considerar qualquer prematuridade suficiente, sem que isso dispense avaliar o restante da história.",
        kind: "check",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Os anticorpos anti-beta-2-glicoproteína I completam o painel padrão de investigação. Solicitar apenas anticardiolipina deixa parte desse painel sem avaliação.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Mostrar em etapas a decisão após duas perdas inexplicadas com seis e oito semanas: reconhecer indicação de pesquisa; não aguardar o terceiro episódio; solicitar anticoagulante lúpico, anticardiolipina e anti-beta-2-glicoproteína I. A decisão é investigar, não declarar SAF.",
        kind: "workedExample",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Após três perdas precoces, o pedido contém apenas anticardiolipina: o que falta para completar o painel? Resposta: anticoagulante lúpico e anti-beta-2-glicoproteína I; incluir como distrator repetir apenas o exame já pedido.",
        kind: "check",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "No retorno após duas perdas inexplicadas com sete e oito semanas, a paciente pergunta se precisa perder outra gestação. Pedir uma orientação curta que combine indicação de investigar agora, os três exames do painel e a ressalva de que investigar não equivale a diagnosticar.",
        kind: "application",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
    ],
    skills: [
      {
        description:
          "Reconhecer as histórias obstétricas que justificam investigar SAF e selecionar os três exames do painel inicial.",
        example:
          "Duas perdas precoces inexplicadas justificam pesquisar anticoagulante lúpico, anticardiolipina e anti-beta-2-glicoproteína I.",
        hard: true,
        name: "Indicar a pesquisa de anticorpos antifosfolípides",
        topic: "Investigação da SAF obstétrica",
        useCase:
          "Decidir quando iniciar a investigação de SAF no atendimento após perdas gestacionais.",
      },
    ],
    title: "Indicações de pesquisa da síndrome antifosfolípide",
  },
  "pt-practitioner-antiphospholipid": {
    canDo: "Indicar quando investigar síndrome antifosfolípide nas perdas gestacionais",
    description:
      "Quando solicitar a investigação de síndrome antifosfolípide, distinguindo indicação de pesquisa dos critérios obstétricos clássicos.",
    estimatedMinutes: 4,
    screens: [
      {
        activityTemplate: null,
        brief:
          "Uma paciente teve duas perdas inexplicadas, com 7 e 9 semanas, sem trombose prévia. É preciso esperar uma terceira perda para pesquisar síndrome antifosfolípide?",
        kind: "hook",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "A ESHRE recomenda pesquisar anticorpos antifosfolípides após duas perdas gestacionais: na paciente com perdas de 7 e 9 semanas, investigar não exige preencher critérios de classificação.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Após uma única morte fetal inexplicada com 12 semanas, com morfologia normal documentada, qual conduta você prevê: investigar agora ou aguardar recorrência? Correta: investigar agora; tentadora: aguardar recorrência.",
        kind: "guess",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Uma morte inexplicada de feto morfologicamente normal a partir de 10 semanas já constitui critério obstétrico clássico: a perda de 12 semanas não exige recorrência.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "O critério clássico de perdas antes de 10 semanas exige três consecutivas e inexplicadas, excluídas causas anatômicas, hormonais e cromossômicas parentais; duas perdas ainda justificam investigação.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Com duas perdas inexplicadas de 6 e 8 semanas, o prontuário propõe adiar a pesquisa até uma terceira. Pedir ao aprendiz corrigir a conduta: investigar agora; distrator: aguardar completar o critério clássico.",
        kind: "check",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Parto de neonato morfologicamente normal antes de 34 semanas por pré-eclâmpsia grave, eclâmpsia ou insuficiência placentária reconhecida é outro critério clássico; parto espontâneo com 32 semanas, isoladamente, não é.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "O painel de investigação reúne anticoagulante lúpico, anticardiolipina IgG/IgM e anti-β2-glicoproteína I IgG/IgM. Na paciente com morte fetal de 12 semanas, pedir apenas anticardiolipina deixa a avaliação incompleta.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Mostrar em passos o caso de parto com 31 semanas por pré-eclâmpsia grave, com neonato morfologicamente normal: reconhecer a causa placentária; conferir o limite de 34 semanas; solicitar o painel completo.",
        kind: "workedExample",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Sem perdas ou trombose, uma paciente teve parto espontâneo com 32 semanas após trabalho de parto prematuro. Perguntar se esse evento isolado indica pesquisa: não; distrator: pesquisar por qualquer parto antes de 34 semanas.",
        kind: "check",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Uma paciente tem duas perdas inexplicadas de 8 semanas e parto com 35 semanas por pré-eclâmpsia grave. Pedir indicação e exames: investigar pelas perdas com o painel completo, sem contar o parto de 35 semanas como critério clássico.",
        kind: "application",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
    ],
    skills: [
      {
        description:
          "Distinguir as situações que justificam pesquisar anticorpos antifosfolípides dos critérios obstétricos clássicos de classificação.",
        example:
          "Duas perdas inexplicadas de 7 e 9 semanas justificam investigação, embora não preencham o critério clássico de três perdas precoces consecutivas.",
        hard: true,
        name: "Indicar a pesquisa de anticorpos antifosfolípides",
        topic: "Investigação da síndrome antifosfolípide",
        useCase:
          "Decidir quando solicitar o painel de anticorpos na investigação das perdas gestacionais.",
      },
    ],
    title: "Indicação da pesquisa de síndrome antifosfolípide",
  },
  /**
   * Planned from memory: it names ASRM's 2012 clinical-only rule, which its 2026 opinion replaced
   * (issue #3966). Written with that opinion as `SOURCES` and without it.
   */
  "pt-practitioner-recurrent-loss-definition": {
    canDo: "Dizer se as perdas de uma paciente entram na definição de perda gestacional recorrente",
    description:
      "Quais perdas entram na definição de perda gestacional recorrente, e quais ficam fora dela.",
    estimatedMinutes: 3,
    screens: [
      {
        activityTemplate: null,
        brief:
          "Uma paciente de 33 anos teve dois beta-hCG positivos neste ano, cada um seguido de sangramento antes de qualquer ultrassom. Ela já tem perda gestacional recorrente?",
        kind: "hook",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Segundo a ASRM (2012), perda gestacional recorrente são duas ou mais perdas de gestações clínicas, documentadas por ultrassonografia ou exame histopatológico.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Por isso, perdas bioquímicas, confirmadas só por beta-hCG e nunca vistas no ultrassom, ficam fora da contagem.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Duas perdas confirmadas só por beta-hCG no sangue, sem ultrassom: a paciente entra na definição? Certo: não, segundo a ASRM. Tentadora: sim, porque duas perdas bastam.",
        kind: "check",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief: "Uma gravidez molar ou ectópica confirmada não entra na contagem de perdas.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Uma paciente teve uma perda com 8 semanas, vista no ultrassom, e uma gravidez ectópica tratada com metotrexato. Ela entra na definição? Não: a ectópica não conta, e resta uma perda só.",
        kind: "application",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
    ],
    skills: [
      {
        description:
          "Perda gestacional recorrente é a perda espontânea de duas ou mais gestações, e a definição diz quais gestações entram na contagem.",
        example: "Uma gravidez ectópica tratada não conta como uma das perdas.",
        hard: false,
        name: "Aplicar a definição de perda gestacional recorrente",
        topic: "Perda gestacional recorrente",
        useCase: "Decidir se a paciente entra na investigação de perda gestacional recorrente.",
      },
    ],
    title: "O que conta como perda gestacional recorrente",
  },
} satisfies Record<string, LessonSpec>;
