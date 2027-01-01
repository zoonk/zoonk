# Statistics

What the statistics pages hold. Their template is the [section page](app-pages.md#section-page), and their order is `useStatsPages`.

- **Energy** says what its number measures right under it ("How strong your study habit is"), then draws the year as Activity does (`StatsCalendar`): a shade for every tenth, and the solid one for a full day alone, so no line counts full days. "How it works" ends the page: what a right answer, a wrong answer and a day without study each change, by their marks and amounts, which every platform takes from core (`ENERGY_CHANGES`, the API's `changes`). Every number of it is a whole percent, on Learn too, so a day that says 100% is a solid one. A learner who hasn't studied yet gets the same page at 0%, since they're the one who needs it explained, never "No statistics yet".
- **Level** says "Brain Power (BP)" beside the learner's total, since its other amounts use the short form alone.
- **Patterns** leads with its finding as one sentence (the day or time the learner answers best, or that it makes no difference) before the charts; a tile without enough answers isn't drawn.
- **A chart's detail shows beside its point**, never in a line elsewhere: hovering, tapping or arrowing to a calendar's square or a chart's column shows its name or date, its value and at most one note in a small tooltip (`ChartInspector`), kept inside the chart and the page's gutter. The chart is one tab stop; leaving, a tap outside or Escape closes the tooltip.
- **A column chart compares groups on a 0–100% scale** from one baseline, each value on top: the best solid blue under a crown badge, the others soft blue, a group with too few answers a hollow dashed outline, one without answers only a dash on the baseline, so neither reads as a result.
