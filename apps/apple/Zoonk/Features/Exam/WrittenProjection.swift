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

  /// Writing is what moves a part not measured yet, or one below its minimum.
  var needsWriting: Bool {
    parts.contains { $0.range == nil || $0.standing == .below }
  }

  /// The first question not measured yet, which "Write" opens (main's `getProjectionWriteTask`).
  var unmeasuredTaskKey: String? {
    parts.lazy.flatMap(\.tasks).first { $0.range == nil }?.key
  }
}

/// The exam's projected score: the objective test and each written part on its own scale, a total
/// once every part is measured, the part still missing otherwise. Never 0, never the objective's
/// percent copied (main's `WrittenProjectionScore`).
struct WrittenProjectionSections: View {
  let projection: WrittenProjection
  let goalId: String
  var estimatesScore = true
  var mocks: Int? = nil
  var recentSource: Text? = nil

  var body: some View {
    Section {
      if let combined = projection.combined, let max = projection.max {
        VStack(alignment: .leading, spacing: 4) {
          PreparationLabel(Text("Estimated score", tableName: "Plan"))
          PointsReadout(range: combined, max: max, decimals: 0)
        }
        .padding(.vertical, 4)
      }

      if estimatesScore || projection.objective != nil {
        ScoreRow(
          name: Text("Objective test", tableName: "Plan"),
          range: projection.objective, max: projection.objectiveMax,
          scale: projection.objectiveScale,
          primary: projection.combined == nil
        ) {
          if projection.objective != nil {
            source.typeStyle(.note).foregroundStyle(.mutedForeground)
          }
        }
      }

      ForEach(projection.parts, id: \.name) { part in
        ScoreRow(
          name: Text(part.name), range: part.range, max: part.max, decimals: part.decimals,
          levels: part.shownScale == .levels,
          minimum: part.minimumPoints, written: true,
          primary: projection.combined == nil && projection.objective == nil
            && projection.parts.count == 1
        ) {
          if part.shownScale == .points, part.tasks.count > 1 {
            VStack(alignment: .leading, spacing: 4) {
              ForEach(part.tasks) { task in
                LabeledContent {
                  if let range = task.range, let max = task.max {
                    Text(verbatim: WritingLabels.range(range, of: max, decimals: part.decimals))
                      .typeStyle(.data)
                      .foregroundStyle(Color(.foreground))
                  } else {
                    Text("Not measured yet", tableName: "Plan")
                      .typeStyle(.note)
                      .foregroundStyle(.mutedForeground)
                  }
                } label: {
                  Text(WritingLabels.taskName(task.writingTask, title: task.name))
                    .typeStyle(.note)
                    .foregroundStyle(.mutedForeground)
                }
              }
            }
          }
          WrittenStandingLine(part: part)
            .typeStyle(.note)
        }
      }
    } footer: {
      if projection.needsWriting {
        WriteNowAction(goalId: goalId, taskKey: projection.unmeasuredTaskKey)
          .padding(.top, 12)
      }
    }
  }

  private var shorterMocks: Text {
    guard let mocks else { return Text("From shorter mock exams", tableName: "Plan") }
    if mocks == 1 { return Text("From your last shorter mock exam", tableName: "Plan") }
    return Text("From your last \(mocks) shorter mock exams", tableName: "Plan")
  }

  @ViewBuilder
  private var source: some View {
    switch projection.objectiveSource {
    case "short":
      shorterMocks
    case "full":
      Text("From full mock exams", tableName: "Plan")
    case "recent":
      recentSource
    default: EmptyView()
    }
  }
}

enum PlanScore {
  static func range(low: Double, high: Double, scale: String?) -> String {
    if scale == "percent" {
      let style = FloatingPointFormatStyle<Double>.Percent(locale: .appLanguage).precision(
        .fractionLength(0))
      let start = (low / 100).formatted(style)
      let end = (high / 100).formatted(style)
      return start == end ? start : String(localized: "\(start)–\(end)", table: "Plan")
    }
    let start = ActivityNumberFormat.format(low, digits: 2, grouping: false)
    let end = ActivityNumberFormat.format(high, digits: 2, grouping: false)
    let range = start == end ? start : String(localized: "\(start)–\(end)", table: "Plan")
    return scale == "toefl" ? String(localized: "Band \(range)", table: "Plan") : range
  }
}

/// A block's one number: the range large, its scale small beside it ("54–61 of 100"). A headline
/// never claims more than its parts, so its ends round outward.
/// The range large, its scale small beside it ("54–61 of 100"), or alone when the exam gives no
/// scale.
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

private struct ScoreRow<Detail: View>: View {
  let name: Text
  let range: WritingRange?
  let max: Double?
  var decimals: Int?
  var scale: String?
  /// Graded by level: no points to wait for.
  var levels: Bool
  var minimum: Double?
  var written: Bool
  var primary: Bool
  @ViewBuilder var detail: Detail

  init(
    name: Text, range: WritingRange?, max: Double?, decimals: Int? = nil, scale: String? = nil,
    levels: Bool = false,
    minimum: Double? = nil, written: Bool = false, primary: Bool = false,
    @ViewBuilder detail: () -> Detail = { EmptyView() }
  ) {
    self.name = name
    self.range = range
    self.max = max
    self.decimals = decimals
    self.scale = scale
    self.levels = levels
    self.minimum = minimum
    self.written = written
    self.primary = primary
    self.detail = detail()
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if primary, let range, let max {
        name.typeStyle(.rowTitle)
        PointsReadout(range: range, max: max, decimals: decimals)
      } else {
        LabeledContent {
          if let range, let max {
            Text(
              verbatim: WritingLabels.range(range, of: max, decimals: decimals, headline: written)
            )
            .typeStyle(.data)
            .foregroundStyle(Color(.foreground))
          } else if let range, !written {
            Text(verbatim: PlanScore.range(low: range.low, high: range.high, scale: scale))
              .typeStyle(.readout).foregroundStyle(Color(.foreground))
          } else if levels {
            Text("Graded by level", tableName: "Plan")
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          } else {
            Text("Not measured yet", tableName: "Plan")
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }
        } label: {
          name.typeStyle(.rowTitle)
        }
      }

      if let max {
        RangeBar(range: range, max: max, minimum: minimum)
      }

      detail
    }
    .accessibilityElement(children: .combine)
  }
}

/// A written part's estimate against its own minimum, as main's `WrittenStandingLine` says it.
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
        line(
          Text("Likely above the \(points) points needed", tableName: "Plan"),
          mark: Image(systemName: "checkmark"),
          style: .mutedForeground)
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

  /// A `Label` inside a `LabeledContent`'s label splits into two lines of it, so the mark sits on
  /// the words' first baseline here instead.
  private func line(_ words: Text, mark: some View, style: some ShapeStyle) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 4) {
      mark.accessibilityHidden(true)
      words
    }
    .foregroundStyle(style)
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

/// The score sheet's "Write", with its failure under it.
private struct WriteNowAction: View {
  let goalId: String
  let taskKey: String?
  @State private var failed = false

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      // As wide as the rows above it, as main's sheet draws it.
      WriteNowButton(goalId: goalId, taskKey: taskKey, failed: $failed)
        .controlSize(.large)
        .buttonSizing(.flexible)

      if failed {
        FailureLine(
          message: LocalizedStringResource(
            "That didn’t go through. Try again in a moment.", table: "Plan"))
      }
    }
  }
}
