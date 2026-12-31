import SwiftUI

/// A written part's points: its range against its own minimum, and each task's. Ranges are nil
/// until that task has an independent first draft with a numeric grade.
struct WrittenPartPoints: Hashable, Decodable, Sendable {
  enum Standing: String, UnknownAPIValue, Sendable {
    case unrecognized
    case below
    case met
    case overlaps
    case unmeasured
  }

  struct Task: Hashable, Decodable, Sendable, Identifiable {
    var key: String
    var max: Double?
    var name: String
    var range: WritingRange?
    var writingTask: WritingTaskName?

    var id: String { key }
  }

  var decimals: Int?
  var max: Double?
  var minimum: PointsMinimum?
  var name: String
  var pending: Bool?
  var range: WritingRange?
  /// Nil from a server before it said; then a part measured in points is in points.
  var scale: WritingScale?
  /// Nil when the part has no minimum.
  var standing: Standing?
  var tasks: [Task]

  var shownScale: WritingScale { scale ?? (range != nil ? .points : .levels) }

  /// The minimum in the part's points, which its range is in: a share of the part becomes points.
  var minimumPoints: Double? {
    guard let minimum else { return nil }
    guard minimum.unit == .percent else { return minimum.value }
    return max.map { minimum.value / 100 * $0 }
  }
}

/// Whether a written part can be estimated in points yet, or its answers are graded by level. A
/// scale this version doesn't know reads as not said, so the part falls back on its range.
enum WritingScale: String, OmittableAPIContent, Sendable {
  case levels
  case points
}

/// The exam's projected score with its written part: a total once every part is measured.
struct WrittenProjection: Hashable, Decodable, Sendable {
  var combined: WritingRange?
  var max: Double?
  var objective: WritingRange?
  var objectiveMax: Double?
  var objectiveScale: String?
  var objectiveSource: String?
  var parts: [WrittenPartPoints]
}

/// A part of the exam with a likely score, or the whole of it.
struct ScorePart {
  let name: String
  let range: WritingRange
  var max: Double?
  var scale: String?
  var decimals: Int?
  /// The exam's written test, which has its own minimum.
  var written: WrittenPartPoints?

  /// Where the scale ends, which a percent has without the exam giving one.
  var scaleEnd: Double? { max ?? (scale == "percent" ? 100 : nil) }

  /// "21–37 of 90", always a range so it never reads as a promise.
  var text: String {
    guard let max else {
      return PlanScore.range(low: range.low, high: range.high, scale: scale)
    }
    return WritingLabels.range(range, of: max, decimals: decimals, headline: true)
  }
}

extension [SyllabusSubject] {
  /// A written part goes by its subject's name, as the exam's page lists it.
  fileprivate func subject(of part: WrittenPartPoints) -> SyllabusSubject? {
    first { $0.writtenPart == part.name }
  }
}

extension GoalStanding.Preparation {
  /// The objective test's likely score, which the sheet's details list when the total leads.
  var objectiveScore: ScorePart? {
    guard let projection = writtenProjection, let range = projection.objective else { return nil }
    return ScorePart(
      name: String(localized: "Objective test", table: "Plan"), range: range,
      max: projection.objectiveMax, scale: projection.objectiveScale)
  }

  /// What the learner would likely score (main's `useLeadScore`): the total once every part has
  /// points, else the first part that does. Nil until one does.
  func leadScore(subjects: [SyllabusSubject]) -> ScorePart? {
    let estimated = String(localized: "Estimated score", table: "Plan")

    guard let projection = writtenProjection else {
      return estimatedScore.map {
        ScorePart(
          name: estimated, range: WritingRange(high: $0.high, low: $0.low), scale: $0.scale)
      }
    }

    if let combined = projection.combined, let max = projection.max {
      return ScorePart(name: estimated, range: combined, max: max, decimals: 0)
    }

    return objectiveScore
      ?? projection.parts.lazy.compactMap { part in
        part.range.map {
          ScorePart(
            name: subjects.subject(of: part)?.shortName ?? part.name, range: $0, max: part.max,
            decimals: part.decimals, written: part)
        }
      }.first
  }
}

/// The likely score, and under it the written tests that aren't the big number itself (main's
/// `ExamScore`).
struct ExamScoreSection: View {
  let lead: ScorePart
  let projection: WrittenProjection?
  let subjects: [SyllabusSubject]
  let openSubject: (_ key: String) -> Void

  var body: some View {
    let written = projection?.parts.filter { $0 != lead.written } ?? []

    Section {
      // Its bar already closes it: a rule right under would be a second line.
      LeadScore(part: lead).listRowSeparator(.hidden, edges: .bottom)

      ForEach(written, id: \.name) { part in
        if let subject = subjects.subject(of: part) {
          Button {
            openSubject(subject.key)
          } label: {
            WrittenRow(name: subject.shortName, part: part).disclosureChevron()
          }
        } else {
          WrittenRow(name: part.name, part: part)
        }
      }
    }
  }
}

private struct LeadScore: View {
  let part: ScorePart

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(part.name).typeStyle(.rowTitle)

      if let max = part.max {
        PointsReadout(range: part.range, max: max, decimals: part.decimals)
      } else {
        BigQuantity(part.text)
      }

      if let end = part.scaleEnd {
        RangeBar(range: part.range, max: end, minimum: part.written?.minimumPoints)
      }

      if let written = part.written {
        WrittenStandingLine(part: written).typeStyle(.note)
      }
    }
    .padding(.vertical, 4)
    .accessibilityElement(children: .combine)
  }
}

private struct WrittenRow: View {
  let name: String
  let part: WrittenPartPoints

  var body: some View {
    LabeledContent {
      Group {
        if let range = part.range {
          Text(
            verbatim: ScorePart(name: name, range: range, max: part.max, decimals: part.decimals)
              .text)
        } else {
          Text(verbatim: "–")
            .accessibilityLabel(Text("Not measured yet", tableName: "Plan"))
        }
      }
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
    } label: {
      VStack(alignment: .leading, spacing: 2) {
        Text(name).typeStyle(.rowTitle).foregroundStyle(Color(.foreground))
        WrittenStandingLine(part: part).typeStyle(.note)
      }
    }
    .accessibilityElement(children: .combine)
  }
}

enum PlanScore {
  static func range(low: Double, high: Double, scale: String?) -> String {
    if scale == "percent" {
      return rangeText((low / 100).formatted(.share()), (high / 100).formatted(.share()))
    }
    let start = ActivityNumberFormat.format(low, digits: 2, grouping: false)
    let end = ActivityNumberFormat.format(high, digits: 2, grouping: false)
    let range = rangeText(start, end)
    return scale == "toefl" ? String(localized: "Band \(range)", table: "Plan") : range
  }
}

/// A block's one number: the range large, its scale small beside it ("54–61 of 100"). A headline
/// never claims more than its parts, so its ends round outward.
struct PointsReadout: View {
  let range: WritingRange
  var max: Double?
  var decimals: Int?

  var body: some View {
    FigureLine(line)
      .monospacedDigit()
  }

  private var line: AttributedString {
    let score = WritingLabels.range(range, decimals: decimals, headline: true)

    guard let max else {
      var figure = AttributedString(score)
      figure.inlinePresentationIntent = .stronglyEmphasized
      return figure
    }

    return AttributedString(
      localized: "**\(score)** of \(WritingLabels.partPoints(max))",
      table: "Essay",
      comment:
        "Estimated points on a written answer or part, the range in bold drawn large and the words small, like “54–61 of 100”."
    )
  }
}

/// Main's `WrittenStandingLine`: reaching the minimum is only ever "likely", since the estimate comes
/// from how closely graders' marks match the board's. An estimate that doesn't surely reach it gets
/// the minimum alone, and one that can't be judged says so, since it would read as a pass. Its type
/// comes from where it sits, so in a mock's "By test" it reads like the objective tests' lines.
struct WrittenStandingLine: View {
  let part: WrittenPartPoints

  var body: some View {
    if let minimum = part.minimumPoints, part.range != nil {
      let points = WritingLabels.points(minimum)

      switch part.standing {
      case .met:
        // A `Label` inside a `LabeledContent`'s label splits into two lines of it, so the mark sits
        // on the words' first baseline here instead.
        HStack(alignment: .firstTextBaseline, spacing: 4) {
          Image(systemName: "checkmark").accessibilityHidden(true)
          Text("Likely above the \(points) points needed", tableName: "Plan")
        }
        .foregroundStyle(.mutedForeground)
      case .below, .overlaps:
        Text(
          "Minimum: \(points)", tableName: "Plan",
          comment:
            "Beside a written part's estimate: the least points it asks for to pass, like \"40\""
        )
        .foregroundStyle(.mutedForeground)
      case .unmeasured:
        Text("Can’t say yet whether this reaches the \(points) points needed", tableName: "Plan")
          .foregroundStyle(.mutedForeground)
      case .unrecognized, nil:
        EmptyView()
      }
    }
  }
}

/// "Write": starts a written task the learner asked for and opens it, as one tap. `failed` says
/// the last tap didn't go through, for its screen to say where its notes go.
struct WriteNowButton: View {
  @Environment(ExamStore.self) private var store
  @Environment(AppRouter.self) private var router

  let goalId: String
  var taskKey: String?
  /// A task with a saved draft continues it.
  var continues = false
  @Binding var failed: Bool

  @State private var writing = VisitRequest<Bool>()

  var body: some View {
    BusyButton(isBusy: writing.isRunning) {
      failed = false
      writing.run {
        switch await store.writeNow(goalId: goalId, taskKey: taskKey) {
        case .done(let written):
          router.open(.essay(blockId: written.blockId, start: written.start))
          return true
        case .failed: return false
        case .obsolete: return nil
        }
      } then: { opened in
        failed = opened == false
      }
    } label: {
      if continues {
        Text("Continue", tableName: "Plan", comment: "Continues a written answer's saved draft")
      } else {
        Text("Write", tableName: "Plan")
      }
    }
    .buttonStyle(.mainAction)
    .onVisitEnd { writing.leave() }
  }
}
