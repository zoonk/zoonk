import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";

/** The same lesson planned for physicians and for everyone, as the planner wrote them. */
export const PRACTITIONER_LESSON_SPECS = {
  "pt-practitioner-antiphospholipid": {
    canDo: "Indicar quando investigar síndrome antifosfolípide nas perdas gestacionais",
    description:
      "Quando solicitar a investigação de síndrome antifosfolípide, distinguindo indicação de pesquisa dos critérios obstétricos clássicos.",
    estimatedMinutes: 4,
    screens: [
      {
        activityTemplate: null,
        kind: "hook",
        visual: null,
        visualKind: "none",
        brief:
          "Uma paciente teve duas perdas inexplicadas, com 7 e 9 semanas, sem trombose prévia. É preciso esperar uma terceira perda para pesquisar síndrome antifosfolípide?",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "explanation",
        visual: null,
        visualKind: "none",
        brief:
          "A ESHRE recomenda pesquisar anticorpos antifosfolípides após duas perdas gestacionais: na paciente com perdas de 7 e 9 semanas, investigar não exige preencher critérios de classificação.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "guess",
        visual: null,
        visualKind: "none",
        brief:
          "Após uma única morte fetal inexplicada com 12 semanas, com morfologia normal documentada, qual conduta você prevê: investigar agora ou aguardar recorrência? Correta: investigar agora; tentadora: aguardar recorrência.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "explanation",
        visual: null,
        visualKind: "none",
        brief:
          "Uma morte inexplicada de feto morfologicamente normal a partir de 10 semanas já constitui critério obstétrico clássico: a perda de 12 semanas não exige recorrência.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "explanation",
        visual: null,
        visualKind: "none",
        brief:
          "O critério clássico de perdas antes de 10 semanas exige três consecutivas e inexplicadas, excluídas causas anatômicas, hormonais e cromossômicas parentais; duas perdas ainda justificam investigação.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "check",
        visual: null,
        visualKind: "none",
        brief:
          "Com duas perdas inexplicadas de 6 e 8 semanas, o prontuário propõe adiar a pesquisa até uma terceira. Pedir ao aprendiz corrigir a conduta: investigar agora; distrator: aguardar completar o critério clássico.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "explanation",
        visual: null,
        visualKind: "none",
        brief:
          "Parto de neonato morfologicamente normal antes de 34 semanas por pré-eclâmpsia grave, eclâmpsia ou insuficiência placentária reconhecida é outro critério clássico; parto espontâneo com 32 semanas, isoladamente, não é.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "explanation",
        visual: null,
        visualKind: "none",
        brief:
          "O painel de investigação reúne anticoagulante lúpico, anticardiolipina IgG/IgM e anti-β2-glicoproteína I IgG/IgM. Na paciente com morte fetal de 12 semanas, pedir apenas anticardiolipina deixa a avaliação incompleta.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "workedExample",
        visual: null,
        visualKind: "none",
        brief:
          "Mostrar em passos o caso de parto com 31 semanas por pré-eclâmpsia grave, com neonato morfologicamente normal: reconhecer a causa placentária; conferir o limite de 34 semanas; solicitar o painel completo.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "check",
        visual: null,
        visualKind: "none",
        brief:
          "Sem perdas ou trombose, uma paciente teve parto espontâneo com 32 semanas após trabalho de parto prematuro. Perguntar se esse evento isolado indica pesquisa: não; distrator: pesquisar por qualquer parto antes de 34 semanas.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "application",
        visual: null,
        visualKind: "none",
        brief:
          "Uma paciente tem duas perdas inexplicadas de 8 semanas e parto com 35 semanas por pré-eclâmpsia grave. Pedir indicação e exames: investigar pelas perdas com o painel completo, sem contar o parto de 35 semanas como critério clássico.",
        skills: [0],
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
  "pt-general-antiphospholipid": {
    canDo: "Indicar quando investigar SAF e quais exames solicitar",
    description:
      "Quando investigar síndrome antifosfolípide após perdas gestacionais e quais exames compõem a pesquisa inicial.",
    estimatedMinutes: 5,
    screens: [
      {
        activityTemplate: null,
        kind: "hook",
        visual: null,
        visualKind: "none",
        brief:
          "Uma paciente perde a segunda gestação antes de completar dez semanas, sem uma causa encontrada. É preciso esperar outra perda para investigar uma possível doença?",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "explanation",
        visual: null,
        visualKind: "none",
        brief:
          "Na síndrome antifosfolípide, ou SAF, anticorpos contra componentes do próprio organismo se associam a problemas como perdas gestacionais. Uma perda isolada, porém, não demonstra essa síndrome.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "guess",
        visual: null,
        visualKind: "none",
        brief:
          "Após duas perdas precoces sem causa conhecida, qual conduta é adequada: “Iniciar a pesquisa” ou “Aguardar uma terceira perda”? A primeira é correta; a segunda é tentadora por confundir investigação com critérios classificatórios.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "explanation",
        visual: null,
        visualKind: "none",
        brief:
          "A pesquisa de anticorpos antifosfolípides pode começar após duas perdas gestacionais, conforme recomendações de investigação de perdas recorrentes. Duas perdas com sete e nove semanas já justificam essa avaliação.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "explanation",
        visual: null,
        visualKind: "none",
        brief:
          "Três perdas consecutivas antes de dez semanas integram um critério obstétrico clássico, após excluir causas anatômicas, hormonais e cromossômicas parentais. Esse critério de classificação não é uma exigência para começar a investigar.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "explanation",
        visual: null,
        visualKind: "none",
        brief:
          "Uma única morte fetal inexplicada a partir de dez semanas, com morfologia normal documentada, já justifica pesquisar SAF. Uma perda nessas condições com quatorze semanas não exige repetição.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "check",
        visual: null,
        visualKind: "none",
        brief:
          "Uma paciente teve uma única morte fetal inexplicada com doze semanas e morfologia normal documentada: investigar agora ou esperar outra perda? Correto: investigar agora; incluir como distrator a exigência de duas perdas em qualquer idade gestacional.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "explanation",
        visual: null,
        visualKind: "none",
        brief:
          "Pressão alta grave da gestação, chamada pré-eclâmpsia grave, também pode motivar a pesquisa quando leva ao nascimento antes de 34 semanas. Um parto com 31 semanas por essa complicação é um exemplo.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "explanation",
        visual: null,
        visualKind: "none",
        brief:
          "Quando a placenta não sustenta adequadamente o bebê, há insuficiência placentária. Um nascimento antes de 34 semanas por essa condição, com bebê sem malformações, também integra os eventos obstétricos clássicos da SAF.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "explanation",
        visual: null,
        visualKind: "none",
        brief:
          "O anticoagulante lúpico é pesquisado por testes de coagulação e faz parte da investigação inicial. Apesar do nome, um resultado positivo não significa que a paciente tenha lúpus.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "explanation",
        visual: null,
        visualKind: "none",
        brief:
          "Os anticorpos anticardiolipina também fazem parte da investigação inicial. No pedido de uma paciente com perdas recorrentes, esse exame deve acompanhar o anticoagulante lúpico.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "check",
        visual: null,
        visualKind: "none",
        brief:
          "Um nascimento com 35 semanas por pré-eclâmpsia grave preenche o critério clássico de nascimento antes de 34 semanas? Correto: não; o erro tentador é considerar qualquer prematuridade suficiente, sem que isso dispense avaliar o restante da história.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "explanation",
        visual: null,
        visualKind: "none",
        brief:
          "Os anticorpos anti-beta-2-glicoproteína I completam o painel padrão de investigação. Solicitar apenas anticardiolipina deixa parte desse painel sem avaliação.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "workedExample",
        visual: null,
        visualKind: "none",
        brief:
          "Mostrar em etapas a decisão após duas perdas inexplicadas com seis e oito semanas: reconhecer indicação de pesquisa; não aguardar o terceiro episódio; solicitar anticoagulante lúpico, anticardiolipina e anti-beta-2-glicoproteína I. A decisão é investigar, não declarar SAF.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "check",
        visual: null,
        visualKind: "none",
        brief:
          "Após três perdas precoces, o pedido contém apenas anticardiolipina: o que falta para completar o painel? Resposta: anticoagulante lúpico e anti-beta-2-glicoproteína I; incluir como distrator repetir apenas o exame já pedido.",
        skills: [0],
      },
      {
        activityTemplate: null,
        kind: "application",
        visual: null,
        visualKind: "none",
        brief:
          "No retorno após duas perdas inexplicadas com sete e oito semanas, a paciente pergunta se precisa perder outra gestação. Pedir uma orientação curta que combine indicação de investigar agora, os três exames do painel e a ressalva de que investigar não equivale a diagnosticar.",
        skills: [0],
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
} satisfies Record<string, LessonSpec>;
