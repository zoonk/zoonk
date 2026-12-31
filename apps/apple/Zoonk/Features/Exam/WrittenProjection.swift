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

/// What the learner would likely score (main's `ExamScore`): one big range, never 0 for a part
/// nobody measured, and the parts it leaves out as rows under it.
struct ExamScoreSection: View {
  let preparation: GoalStanding.Preparation
  /// The exam's subjects, by whose names its written tests go.
  let subjects: [SyllabusSubject]
  let openSubject: (_ key: String) -> Void

  var body: some View {
    let lead = lead

    Section {
      // Its bar already closes it: a rule right under would be a second line.
      if let lead { LeadScore(part: lead).listRowSeparator(.hidden, edges: .bottom) }

      ForEach(parts.filter { $0.id != lead?.id }) { part in
        if let key = part.subjectKey {
          Button {
            openSubject(key)
          } label: {
            PartRow(part: part).disclosureChevron()
          }
        } else {
          PartRow(part: part)
        }
      }
    }
  }

  /// The total once every part has points, else the first part that does.
  private var lead: ScorePart? {
    let estimated = String(localized: "Estimated score", table: "Plan")

    guard let projection = preparation.writtenProjection else {
      return preparation.estimatedScore.map {
        ScorePart(
          id: "score", name: estimated, range: WritingRange(high: $0.high, low: $0.low),
          scale: $0.scale)
      }
    }

    if let combined = projection.combined, let max = projection.max {
      return ScorePart(id: "score", name: estimated, range: combined, max: max, decimals: 0)
    }

    return parts.first { $0.range != nil }
  }

  private var parts: [ScorePart] {
    guard let projection = preparation.writtenProjection else { return [] }

    let written = projection.parts.enumerated().map { index, part in
      let subject = subjects.first { $0.writtenPart == part.name }
      return ScorePart(
        id: "written-\(index)", name: subject?.shortName ?? part.name, range: part.range,
        max: part.max, decimals: part.decimals, written: part, subjectKey: subject?.key)
    }

    guard preparation.estimatesScore != false || projection.objective != nil else {
      return written
    }

    let objective = ScorePart(
      id: "objective", name: String(localized: "Objective test", table: "Plan"),
      range: projection.objective, max: projection.objectiveMax, scale: projection.objectiveScale)
    return [objective] + written
  }
}

private struct ScorePart: Identifiable {
  let id: String
  let name: String
  let range: WritingRange?
  var max: Double?
  var scale: String?
  var decimals: Int?
  /// The exam's written test, which has its own minimum.
  var written: WrittenPartPoints?
  /// The subject whose page the part is practiced on.
  var subjectKey: String?

  /// Where the scale ends, which a percent has without the exam giving one.
  var scaleEnd: Double? { max ?? (scale == "percent" ? 100 : nil) }
}

private struct LeadScore: View {
  let part: ScorePart

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(part.name).typeStyle(.rowTitle)

      if let range = part.range {
        if let max = part.max {
          PointsReadout(range: range, max: max, decimals: part.decimals)
        } else {
          BigQuantity(PlanScore.range(low: range.low, high: range.high, scale: part.scale))
        }

        if let end = part.scaleEnd {
          RangeBar(range: range, max: end, minimum: part.written?.minimumPoints)
        }
      }

      if let written = part.written {
        WrittenStandingLine(part: written).typeStyle(.note)
      }
    }
    .padding(.vertical, 4)
    .accessibilityElement(children: .combine)
  }
}

private struct PartRow: View {
  let part: ScorePart

  var body: some View {
    LabeledContent {
      Group {
        if let range = part.range {
          Text(verbatim: value(range))
        } else {
          Text(verbatim: "–")
            .accessibilityLabel(Text("Not measured yet", tableName: "Plan"))
        }
      }
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
    } label: {
      VStack(alignment: .leading, spacing: 2) {
        Text(part.name).typeStyle(.rowTitle).foregroundStyle(Color(.foreground))
        if let written = part.written {
          WrittenStandingLine(part: written).typeStyle(.note)
        }
      }
    }
    .accessibilityElement(children: .combine)
  }

  private func value(_ range: WritingRange) -> String {
    guard let max = part.max else {
      return PlanScore.range(low: range.low, high: range.high, scale: part.scale)
    }
    return WritingLabels.range(
      range, of: max, decimals: part.decimals, headline: part.written != nil)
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
