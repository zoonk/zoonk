import Foundation

extension FormulaModelView.ShownChange {
  func label(unit: String?) -> String {
    label(unit: unit, locale: .appLanguage)
  }
}

extension FormulaModelView {
  func change(in domain: ClosedRange<Double>, showsAnswer: Bool) -> Change? {
    change(in: domain, showsAnswer: showsAnswer, locale: .appLanguage)
  }

  func readouts(places: Int? = nil) -> [Readout] {
    fields.outputs.map { output in
      let value = outputAt(output, now)
      let before = readoutBaseline.flatMap { outputAt(output, $0.values) }
      let change = shownChange(output, value, before)
      var note: String?

      if output.states == nil, let before, let change {
        note =
          readoutBaseline?.kind == .whatIf
          ? String(
            localized: "\(ActivityNumberFormat.format(before, unit: output.unit)) before",
            table: "ActivitiesCharts")
          : String(
            localized:
              "\(change.label(unit: output.unit)) from the start",
            table: "ActivitiesCharts")
      }

      return Readout(
        id: output.id, label: output.label,
        value: output.states?.first(where: { $0.value == value })?.label
          ?? value.map {
            ActivityNumberFormat.format(
              $0, unit: output.unit, digits: output.id == charted.id ? places : nil,
              rounding: .toNearestOrAwayFromZero)
          } ?? "", note: note,
        isPrimary: output.id == charted.id)
    }
  }
}
