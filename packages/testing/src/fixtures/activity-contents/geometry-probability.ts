import { citedData, reasonedChoice } from "./activity-checks";

export const geometryProbabilityActivities = {
  chartReader: {
    check: {
      ...reasonedChoice("How much did CO₂ rise from 2010 to 2020?", [
        { isCorrect: false, reason: "That's the rise from 1960 to 1970.", text: "9 ppm", value: 9 },
        { isCorrect: true, reason: "It went from 390 to 414 ppm.", text: "24 ppm", value: 24 },
        {
          isCorrect: false,
          reason: "The line climbs 24 ppm in that decade, less than half of 50.",
          text: "50 ppm",
          value: 50,
        },
      ]),
      output: "late",
    },
    data: citedData,
    fields: {
      points: [
        { x: 1960, y: 317 },
        { x: 1970, y: 326 },
        { x: 2010, y: 390 },
        { x: 2020, y: 414 },
      ],
      spans: [
        { from: 1960, id: "early", label: "1960 to 1970", to: 1970 },
        { from: 2010, id: "late", label: "2010 to 2020", to: 2020 },
      ],
      statistic: "change",
      xLabel: "Year",
      yLabel: "CO₂ (ppm)",
    },
    prompt: "Measure the rise decade by decade.",
    template: "chartReader",
  },
};
