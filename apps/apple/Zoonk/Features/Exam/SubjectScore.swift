import Foundation

func subjectScore(share: Double?, qualifyingParts: [QualifyingPart]?, group: String? = nil)
  -> [String]
{
  if let qualifyingParts, !qualifyingParts.isEmpty {
    let requirements = qualifyingParts.map { part in
      let minimum =
        part.minimum.map { minimumText($0, max: part.max) }
        ?? String(
          localized: "Pass required", table: "Exam",
          comment: "A qualifying part without a stated minimum")
      return part.name == group ? minimum : [part.name, minimum].joinedFacts()
    }
    return requirements + [
      String(
        localized: "Doesn't count toward the total", table: "Mock",
        comment: "A qualifying test that only has to reach its minimum")
    ]
  }

  guard let share, share > 0 else { return [] }
  let percent = share.formatted(.percent.precision(.fractionLength(0...2)).locale(.appLanguage))
  return [
    String(
      localized: "\(percent) of your final score", table: "Exam", comment: "A subject's weight")
  ]
}

func minimumText(_ minimum: PointsMinimum, max: Double?) -> String {
  if minimum.unit == .percent {
    let percent = (minimum.value / 100).formatted(
      .percent.precision(.fractionLength(0...3)).locale(.appLanguage))
    return String(localized: "Minimum to pass: \(percent) of the points", table: "Plan")
  }
  guard let max else {
    return String(
      localized: "Minimum to pass: \(WritingLabels.partPoints(minimum.value))", table: "Plan")
  }
  return String(
    localized:
      "Minimum to pass: \(WritingLabels.partPoints(minimum.value)) of \(WritingLabels.partPoints(max))",
    table: "Plan")
}
