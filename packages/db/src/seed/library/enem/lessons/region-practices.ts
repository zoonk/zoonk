import { t } from "../../../_utils/localize";
import { type SeedStep } from "../../types";
import { censoLiteracyTable } from "../enem-data-tables";

export const allianceMap: SeedStep = {
  content: {
    check: {
      explanation: t(
        "São Paulo and Minas Gerais share a border in the Southeast. Their political leaders often worked together to influence who became president.",
        "São Paulo e Minas Gerais fazem divisa no Sudeste. Seus líderes políticos muitas vezes se aliavam para influenciar a escolha do presidente.",
      ),
      kind: "interaction",
    },
    fields: {
      baseMapId: "brazil-states",
      places: [],
      target: { count: 2, ids: ["BR-MG", "BR-SP"] },
    },
    practice: {
      bridge: {
        text: t(
          "Where did those political alliances take shape? Mark the two states from the example to see how close they are.",
          "Onde surgiram essas alianças políticas? Marque os dois estados do exemplo para ver como ficam perto um do outro.",
        ),
        title: t("Let’s put the alliance on the map.", "Vamos localizar a aliança no mapa."),
      },
      hints: [
        {
          text: t(
            "Tap two states or pick their names below the map.",
            "Toque em dois estados ou escolha os nomes abaixo do mapa.",
          ),
        },
        {
          text: t(
            "Look in the Southeast. One state touches the ocean and the other lies inland.",
            "Procure no Sudeste. Um estado fica no litoral e o outro, no interior.",
          ),
        },
      ],
    },
    prompt: t("Mark São Paulo and Minas Gerais.", "Marque São Paulo e Minas Gerais."),
    template: "mapExplorer",
  },
  kind: "activity",
  screen: "application",
};

const regions = new Map([
  ["Norte", "BR-N"],
  ["Nordeste", "BR-NE"],
  ["Sudeste", "BR-SE"],
  ["Sul", "BR-S"],
  ["Centro-Oeste", "BR-CO"],
]);

const {
  observations,
  sourceHash,
  id: table,
  publisher,
  publication,
  url,
  unit,
} = censoLiteracyTable;

const legend = observations.map(({ row, value }) => {
  const id = regions.get(row);

  if (!id) {
    throw new Error(`Missing map region for ${row}`);
  }

  return { id, value };
});

const threshold = 96;

export const literacyMap: SeedStep = {
  content: {
    check: {
      explanation: t(
        "The South (96.55%) and Southeast (96.08%) both cleared 96%. The Central-West came close at 94.94%.",
        "O Sul (96,55%) e o Sudeste (96,08%) passaram de 96%. O Centro-Oeste chegou perto, com 94,94%.",
      ),
      kind: "interaction",
    },
    data: {
      drawnFrom: { observations: observations.map(({ id }) => id), sourceHash, table },
      source: { publisher, title: publication, url },
    },
    fields: {
      baseMapId: "brazil-regions",
      places: [],
      target: {
        count: 1,
        ids: legend.filter((item) => item.value > threshold).map((item) => item.id),
        legend,
        unit,
      },
    },
    practice: {
      bridge: {
        text: t(
          "In the 2022 census, two regions had literacy rates over 96% for people aged 15 and up. Find either one to see how the five regions compare.",
          "No Censo de 2022, duas regiões passaram de 96% de alfabetização entre pessoas de 15 anos ou mais. Encontre uma delas para comparar as cinco regiões.",
        ),
        title: t("Let’s go from chart to map.", "Vamos do gráfico ao mapa."),
      },
      hints: [
        {
          text: t(
            "Tap a region or choose its name below the map.",
            "Toque em uma região ou escolha o nome abaixo do mapa.",
          ),
        },
        {
          text: t(
            "Think of the two tallest bars. Both regions touch the Atlantic.",
            "Lembre das duas barras mais altas. As duas regiões têm litoral.",
          ),
        },
      ],
    },
    prompt: t("Find a region above 96%.", "Marque uma região acima de 96%."),
    template: "mapExplorer",
  },
  kind: "activity",
  screen: "application",
};
