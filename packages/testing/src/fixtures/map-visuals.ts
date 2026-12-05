const LOW_RANGE_LIMIT = 6;

/** A ranges map of Brazil's five regions with values, written in Portuguese. */
export function brazilRegionsMapFixture() {
  return {
    baseMapId: "brazil-regions" as const,
    classes: [
      {
        label: "Até 6%",
        regions: [
          { id: "BR-CO", name: "Centro-Oeste", value: 4.2 },
          { id: "BR-SE", name: "Sudeste", value: 2.9 },
          { id: "BR-S", name: "Sul", value: 2.8 },
        ],
        upTo: LOW_RANGE_LIMIT as number | null,
      },
      {
        label: "Mais de 6%",
        regions: [
          { id: "BR-NE", name: "Nordeste", value: 11.7 },
          { id: "BR-N", name: "Norte", value: 6.4 },
        ],
        upTo: null as number | null,
      },
    ],
    kind: "map" as const,
    scale: "ranges" as const,
    source: "IBGE, Censo 2022" as string | null,
    title: "Analfabetismo de 15 anos ou mais, 2022",
    unit: "%" as string | null,
  };
}
