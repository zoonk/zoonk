import Foundation

extension FormulaModelView {
  func change(in domain: ClosedRange<Double>, showsAnswer: Bool) -> Change? {
    change(in: domain, showsAnswer: showsAnswer, locale: .appLanguage)
  }

  func readouts(places: Int? = nil) -> [Readout] {
    let whatIf = readoutBaseline.flatMap { $0.kind == .whatIf ? $0 : nil }

    return fields.outputs.map { output in
      let digits = output.id == charted.id ? places : nil
      let format = { (value: Double) in
        ActivityNumberFormat.format(
          value, unit: output.unit, digits: digits, rounding: .toNearestOrAwayFromZero)
      }
      let value = outputAt(output, now)
      let reading = value.map(format)
      let before = whatIf.flatMap { outputAt(output, $0.values) }.map(format)
      // Compared as shown, so 0,24 A to 0,26 A at one decimal is no change.
      var note: String?

      if output.states == nil, let reading, let before, before != reading {
        note = String(localized: "\(before) before", table: "ActivitiesCharts")
      }

      return Readout(
        id: output.id, label: output.label,
        value: output.states?.first(where: { $0.value == value })?.label ?? reading ?? "",
        note: note,
        isPrimary: output.id == charted.id)
    }
  }
}
