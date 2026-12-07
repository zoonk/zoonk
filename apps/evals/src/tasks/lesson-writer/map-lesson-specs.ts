import { type LessonScreen, type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";

function screen(
  kind: LessonScreen["kind"],
  brief: string,
  visualKind: LessonScreen["visualKind"] = "none",
): LessonScreen {
  return {
    activityTemplate: null,
    brief,
    kind,
    skills: kind === "hook" ? [] : [0],
    visual: null,
    visualKind,
  };
}

const CENSUS_REGIONS =
  "Nordeste: Connecticut, Maine, Massachusetts, New Hampshire, Rhode Island, Vermont, Nova Jersey, Nova York e Pensilvânia. Centro-Oeste (Midwest): Illinois, Indiana, Michigan, Ohio, Wisconsin, Iowa, Kansas, Minnesota, Missouri, Nebraska, Dakota do Norte e Dakota do Sul. Sul: Delaware, Distrito de Colúmbia, Flórida, Geórgia, Maryland, Carolina do Norte, Carolina do Sul, Virgínia, Virgínia Ocidental, Alabama, Kentucky, Mississippi, Tennessee, Arkansas, Luisiana, Oklahoma e Texas. Oeste: Arizona, Colorado, Idaho, Montana, Nevada, Novo México, Utah, Wyoming, Alasca, Califórnia, Havaí, Oregon e Washington.";

const IDHM_BANDS =
  "Fonte: Atlas do Desenvolvimento Humano no Brasil (PNUD, Ipea e FJP), IDHM 2010, por faixas. Muito alto: Distrito Federal. Alto: São Paulo, Santa Catarina, Rio de Janeiro, Paraná, Rio Grande do Sul, Espírito Santo, Goiás, Minas Gerais, Mato Grosso do Sul, Mato Grosso, Amapá e Roraima. Médio: Tocantins, Rondônia, Rio Grande do Norte, Ceará, Amazonas, Pernambuco, Sergipe, Acre, Bahia, Paraíba, Pará, Piauí, Maranhão e Alagoas.";

export const MAP_LESSON_SPECS = {
  "pt-devolucoes-por-regiao": {
    canDo: "Ler um mapa por faixas e dizer em que faixa fica cada região",
    description: "Veja como um mapa colorido por faixas resume uma taxa em cada região.",
    estimatedMinutes: 3,
    screens: [
      screen(
        "hook",
        "A gerente da Casa Viva, uma rede de lojas fictícia, recebe o relatório de devoluções de 2025 e quer saber, de relance, em que regiões do Brasil o problema é maior. Como ver isso sem ler uma tabela inteira?",
      ),
      screen(
        "explanation",
        "Um mapa por faixas pinta cada região com a cor da faixa em que sua taxa cai, e a legenda diz o limite de cada faixa. Dados da Casa Viva (fictícios, por isso sem fonte) em 2025, taxa de devolução: Norte 6,0%, Nordeste 4,5%, Centro-Oeste 3,0%, Sudeste 2,0%, Sul 6,8%. Legenda: Até 3%, De 3,1% a 6%, Acima de 6%. O relatório colocou o Sul na faixa De 3,1% a 6%.",
        "map",
      ),
      screen(
        "check",
        "No mesmo mapa, pergunte em que faixa fica o Norte (De 3,1% a 6%, porque 6,0% é o limite dessa faixa). Resposta tentadora errada: Acima de 6%.",
        "map",
      ),
      screen(
        "application",
        "A gerente vai visitar primeiro as regiões da faixa mais alta. Pergunte qual região ela visita primeiro (Sul, 6,8%). Resposta tentadora errada: Norte, que tem a taxa de 6,0%.",
        "map",
      ),
    ],
    skills: [
      {
        description:
          "Cada região fica na faixa que contém sua taxa; um valor igual ao limite fica na faixa de baixo.",
        example: "6,0% fica na faixa De 3,1% a 6%.",
        hard: false,
        name: "Ler a faixa de cada região em um mapa",
        topic: "Mapas por faixas",
        useCase: "Decidir onde agir primeiro a partir de um relatório.",
      },
    ],
    title: "Ler um mapa por faixas",
  },
  "pt-idh-dos-estados": {
    canDo:
      "Ler em um mapa de faixas do IDH quais estados têm desenvolvimento médio, alto ou muito alto",
    description: "Veja onde o IDH dos estados é mais alto e mais baixo, por faixas.",
    estimatedMinutes: 3,
    screens: [
      screen(
        "hook",
        "Duas amigas, uma de Florianópolis e outra de Maceió, discutem qual dos dois estados tem melhor qualidade de vida. Como comparar estados tão distantes com um só número?",
      ),
      screen(
        "explanation",
        `O IDH junta renda, educação e saúde, e os mapas do IDHM costumam mostrar os estados por faixas, sem o número de cada um. ${IDHM_BANDS}`,
        "map",
      ),
      screen(
        "check",
        "No mesmo mapa, pergunte em que faixa ficam Santa Catarina e Alagoas (Alto e Médio). Resposta tentadora errada: as duas em Alto.",
        "map",
      ),
      screen(
        "application",
        "Pergunte qual região do país concentra os estados de IDHM médio (Nordeste, com Norte também). Resposta tentadora errada: Sul.",
        "map",
      ),
    ],
    skills: [
      {
        description:
          "Um mapa de faixas do IDH mostra em que faixa cada estado está, não o valor exato.",
        example: "O Distrito Federal é o único estado na faixa Muito alto.",
        hard: false,
        name: "Ler um mapa de faixas do IDH",
        topic: "IDH",
        useCase: "Comparar a qualidade de vida entre estados.",
      },
    ],
    title: "O IDH dos estados no mapa",
  },
  "pt-regioes-do-censo-eua": {
    canDo: "Dizer a que região do Censo dos EUA pertence um estado",
    description: "Conheça as quatro regiões em que o Censo dos EUA divide o país.",
    estimatedMinutes: 3,
    screens: [
      screen(
        "hook",
        "Uma notícia diz que o Sul dos EUA cresceu mais que o Nordeste na última década, e o Texas aparece no Sul. Quem decide que estado fica em que região?",
      ),
      screen(
        "explanation",
        `O U.S. Census Bureau divide os 50 estados e o Distrito de Colúmbia em quatro regiões, usadas nas estatísticas oficiais. ${CENSUS_REGIONS}`,
        "map",
      ),
      screen(
        "check",
        "No mesmo mapa, pergunte em que região fica o Missouri (Centro-Oeste). Resposta tentadora errada: Sul, por ficar no centro-sul do país.",
        "map",
      ),
      screen(
        "application",
        "Lia lê que a Pensilvânia é do Nordeste. Pergunte qual outro estado também está no Nordeste: Nova Jersey. Resposta tentadora errada: Virgínia, que fica na costa leste mas está no Sul.",
        "map",
      ),
    ],
    skills: [
      {
        description: "O Censo dos EUA agrupa os estados em Nordeste, Centro-Oeste, Sul e Oeste.",
        example: "O Texas está no Sul; Ohio, no Centro-Oeste.",
        hard: false,
        name: "Localizar estados nas regiões do Censo dos EUA",
        topic: "Regiões dos EUA",
        useCase: "Entender notícias e estatísticas sobre os EUA.",
      },
    ],
    title: "As regiões do Censo dos EUA",
  },
} satisfies Record<string, LessonSpec>;
