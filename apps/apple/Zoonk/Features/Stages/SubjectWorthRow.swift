import SwiftUI

/// Main's `SubjectWorthRow`: a bar as long as what the subject counts for beside the one that counts
/// most, filled as far as the learner is ready in it, so the gray left is what's still to win.
struct SubjectWorthRow: View {
  @Environment(\.stacksContent) private var isStacked
  let subject: SyllabusSubject
  let worth: Double
  let most: Double
  let showQuestions: Bool
  let sharedExams: [GoalSyllabus.SharedExam]
  /// The row's own width, which its section's headings follow.
  @Binding var width: CGFloat

  /// Main's container widths: the bar beside the name from 32rem, the question count too from 42rem.
  private static let wideFrom: CGFloat = 512
  private static let questionsFrom: CGFloat = 672
  private static let widestBar: CGFloat = 320

  private var isPlanned: Bool { subject.notPlannedReason == nil }

  var body: some View {
    let isWide = width >= Self.wideFrom && !isStacked
    // The bars need their whole length to compare, so on a phone they take a line of their own.
    let layout =
      isWide
      ? AnyLayout(HStackLayout(spacing: 24))
      : AnyLayout(VStackLayout(alignment: .leading, spacing: 6))

    layout {
      VStack(alignment: .leading, spacing: 2) {
        SubjectName(subject: subject, sharedExams: sharedExams)
        if !isPlanned { SubjectNote(subject: subject, isExam: true) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      if isWide, showQuestions, width >= Self.questionsFrom {
        SubjectQuestions(count: subject.questions)
          .frame(width: 104, alignment: .trailing)
      }

      bar.frame(maxWidth: isWide ? Self.widestBar : .infinity)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      width = $0
    }
    .accessibilityElement(children: .combine)
  }

  private var preparation: Double? { isPlanned ? subject.preparation : nil }

  private var bar: some View {
    WorthBarLayout(fraction: worth / most) {
      Meter(value: preparation ?? 0, fill: .success, height: 8)
        .layoutPart(.note, words: false)
        .accessibilityHidden(true)

      Text(worth, format: .share())
        .typeStyle(.data)
        .foregroundStyle(isPlanned ? Color(.foreground) : .mutedForeground)
        .fixedSize()
        .accessibilityLabel(Text(verbatim: spoken))

      // As wide as any number gets, so every bar has the same room.
      Text(1.0, format: .share())
        .typeStyle(.data)
        .fixedSize()
        .hidden()
    }
  }

  private var spoken: String {
    let share = worth.formatted(.share())
    guard let preparation else { return share }

    let ready = String(
      localized: "Your preparation: \(preparation.formatted(.share()))", table: "Plan",
      comment:
        "Read aloud on an exam's subject, after how much of the exam it's worth: how ready the learner is in it, as a percent."
    )
    return [share, ready].joined(separator: ", ")
  }
}

/// A bar as long as `fraction` of the room the widest number leaves, and its own number at its end.
private struct WorthBarLayout: Layout {
  let fraction: Double
  private static let spacing: CGFloat = 8
  private static let shortest: CGFloat = 6

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let number = subviews[2].sizeThatFits(.unspecified)
    let bar = subviews[0].sizeThatFits(.unspecified)
    return CGSize(
      width: proposal.replacingUnspecifiedDimensions().width,
      height: max(number.height, bar.height))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let room = bounds.width - subviews[2].sizeThatFits(.unspecified).width - Self.spacing
    let length = max(Self.shortest, room * fraction)

    subviews[0].place(
      at: CGPoint(x: bounds.minX, y: bounds.midY), anchor: .leading,
      proposal: .init(width: length, height: nil))
    subviews[1].place(
      at: CGPoint(x: bounds.minX + length + Self.spacing, y: bounds.midY), anchor: .leading,
      proposal: .unspecified)
    subviews[2].place(at: bounds.origin, anchor: .topLeading, proposal: .unspecified)
  }
}

/// A subject's name and the other exams that share it.
struct SubjectName: View {
  let subject: SyllabusSubject
  let sharedExams: [GoalSyllabus.SharedExam]

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(subject.shortName)
        .typeStyle(.rowTitle)
        .foregroundStyle(
          subject.notPlannedReason == nil ? Color(.foreground) : .mutedForeground
        )
        .layoutPart(.label, text: Text(subject.shortName))
        .wholeWords(subject.shortName, in: .rowTitle)

      AlsoInExams(exams: sharedExams)
    }
  }
}

/// Why a subject isn't in the plan, or how far its lessons are where nothing measures it.
struct SubjectNote: View {
  let subject: SyllabusSubject
  let isExam: Bool

  var body: some View {
    Group {
      if subject.notPlannedReason == "skipped" {
        Text("Skipped\u{00A0}· your choice", tableName: "Plan")
      } else if let reason = subject.notPlannedReason {
        planOutsideReason(reason, module: !isExam)
      } else if isExam && !subject.isExtra && subject.preparation == nil {
        Text("Not measured yet", tableName: "Plan")
      } else {
        Text("\(subject.lessonsDone) of \(subject.lessonsTotal) lessons", tableName: "Plan")
      }
    }
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
    .balancedLines()
    .layoutPart(.note)
  }
}

struct SubjectQuestions: View {
  let count: Int?

  var body: some View {
    if let count, count > 0 {
      Text(
        "\(count) questions", tableName: "Plan",
        comment: "[assessment-count] How many questions a subject has on the exam."
      )
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
      .lineLimit(1)
    }
  }
}
