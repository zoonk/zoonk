import { type ColorGroup } from "./color";

export const VIZ_GROUP: ColorGroup = {
  id: "viz",
  intro:
    "Three hues for data inside interactive activities, apart from every meaning outside the canvas. Never blue (progress) or violet (Brain Power).",
  title: "Activity visuals",
  tokens: [
    {
      meaning: "The thing the learner moves.",
      name: "viz-accent",
      text: true,
      use: "A slider's point, a moved body.",
    },
    {
      meaning: "A target, a highlight or a prize.",
      name: "viz-highlight",
      text: true,
      use: "A target line, look here inside a chart.",
    },
    {
      meaning: "A second series.",
      name: "viz-secondary",
      text: true,
      use: "The other line or set in a comparison.",
    },
    {
      avoid: "Anything outside a chart: green there would read as right, and progress is blue.",
      meaning: "A chart's fourth series.",
      name: "viz-series-4",
      use: "A chart's fourth bars or line. Lighter than the first three, so it stays apart for color-blind readers.",
    },
    {
      meaning: "A chart's fifth series.",
      name: "viz-series-5",
      use: "A chart's fifth bars or line: a slate, the darkest of the six in light.",
    },
    {
      meaning: "A chart's sixth series.",
      name: "viz-series-6",
      use: "A chart's sixth bars or line. Past six, the colors repeat drawn open: outlined bars, dashed lines with hollow points.",
    },
    {
      avoid: "Categories, which take the series colors; a lone highlight, which takes the accent.",
      meaning: "A map's lowest range.",
      name: "viz-step-1",
      use: "The first of a map's ordered ranges. Two ranges use steps 2 and 4, three use 1, 3 and 5, four skip step 3.",
    },
    {
      meaning: "A map's second range step.",
      name: "viz-step-2",
      use: "The ramp's second step: each step is a lightness step on the accent hue.",
    },
    {
      meaning: "A map's middle range step.",
      name: "viz-step-3",
      use: "The ramp's third step, left out with four ranges so neighbors stay apart.",
    },
    { meaning: "A map's fourth range step.", name: "viz-step-4", use: "The ramp's fourth step." },
    {
      meaning: "A map's highest range.",
      name: "viz-step-5",
      use: "The last range: darkest in light, lightest in dark, so more always reads stronger.",
    },
  ],
};
