import Foundation

extension FormulaModelView {
  func change(in domain: ClosedRange<Double>, showsAnswer: Bool) -> Change? {
    change(in: domain, showsAnswer: showsAnswer, locale: .appLanguage)
  }

  /// Under a reading only "{value} before", once a what-if is on: the slider's own label and the
  /// point on the curve already show what moving a control changed.
  func readouts(places: Int? = nil) -> [Readout] {
    let whatIf = readoutBaseline.flatMap { $0.kind == .whatIf ? $0 : nil }

    return fields.outputs.map { output in
      let digits = output.id == charted.id ? places : nil
      // The reading changed only if it shows another number, so 0,24 A to 0,26 A says nothing at
      // one decimal.
      let shown = { (value: Double) in
        digits.map { places in
          let scale = pow(10, Double(places))
          return (value * scale).rounded(.toNearestOrAwayFromZero) / scale
        } ?? value
      }
      let value = outputAt(output, now)
      let before = whatIf.flatMap { outputAt(output, $0.values) }
      var note: String?

      if output.states == nil, let before,
        shownChange(output, value.map(shown), shown(before)) != nil
      {
        note = String(
          localized: "\(ActivityNumberFormat.format(before, unit: output.unit)) before",
          table: "ActivitiesCharts")
      }

      return Readout(
        id: output.id, label: output.label,
        value: output.states?.first(where: { $0.value == value })?.label
          ?? value.map {
            ActivityNumberFormat.format(
              $0, unit: output.unit, digits: digits, rounding: .toNearestOrAwayFromZero)
          } ?? "", note: note,
        isPrimary: output.id == charted.id)
    }
  }
}
