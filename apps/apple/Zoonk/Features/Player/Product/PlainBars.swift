import SwiftUI

extension LessonChart {
  /// One value for each thing compared, none under zero, which a row's name and its number say whole.
  var isPlain: Bool {
    chart == .bar && series.count == 1 && series[0].values.allSatisfy { $0 >= 0 }
  }
}

/// A chart with nothing to read but its rows: a name, a number and a bar, the longest standing out.
/// The screen's one line says what they mean, so it has no title and no axes.
struct PlainBars: View {
  let chart: LessonChart

  var body: some View {
    let values = chart.series.first?.values ?? []
    let largest = values.max() ?? 0
    // The track behind a share is the whole it's a share of.
    let whole = chart.unit == "%" ? max(100, largest) : largest

    VStack(alignment: .leading, spacing: 4) {
      VStack(alignment: .leading, spacing: 20) {
        ForEach(Array(zip(chart.categories, values).enumerated()), id: \.offset) { _, row in
          VStack(alignment: .leading, spacing: 8) {
            AccessibilityStack(spacing: 16, stackedSpacing: 2) {
              Text(verbatim: row.0)
                .frame(maxWidth: .infinity, alignment: .leading)
              Text(
                verbatim: LessonVisualValue.format(row.1, unit: chart.unit, locale: .appLanguage)
              )
              .typeWeight(.medium)
              .monospacedDigit()
            }
            .typeStyle(.reading)
            .foregroundStyle(Color(.foreground))

            Meter(
              value: row.1, total: whole > 0 ? whole : 1,
              fill: row.1 == largest ? .vizAccent : Color.mutedForeground.opacity(0.45), height: 10
            )
            .accessibilityHidden(true)
          }
          .accessibilityElement(children: .combine)
        }
      }
      .padding(16)
      .frame(maxWidth: .infinity, alignment: .leading)
      .panel()

      DataNote(
        source: chart.source, url: chart.sourceUrl.flatMap(URL.init(string:)),
        fileId: chart.fileId, fileName: chart.fileName, isNamed: true)
    }
  }
}
