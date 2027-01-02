import SwiftUI

/// A question about what the learner just got wrong, and their buddy answering it.
struct AskCard: View {
  private static let answer = [0.92, 1, 0.64]

  @Environment(\.drawingEm) private var em
  @Environment(\.drawingFill) private var fill

  var body: some View {
    VStack(alignment: .leading, spacing: 0.9 * em) {
      DrawnText(
        Text(
          "Why isn’t it this one?", tableName: "HowItWorks",
          comment:
            "What a learner asks a tutor about the question they just got wrong, as short as it can be."
        ), weight: .medium
      )
      .padding(.horizontal, em)
      .padding(.vertical, 0.65 * em)
      .background(fill, in: .rect(cornerRadius: 1.1 * em, style: .continuous))
      .frame(maxWidth: .infinity, alignment: .trailing)

      HStack(alignment: .top, spacing: 0.75 * em) {
        LearnersBuddy(expression: .happy, side: 3, showsFace: true)

        VStack(alignment: .leading, spacing: 0.65 * em) {
          ForEach(Self.answer, id: \.self) { TextLine(share: $0) }
        }
        .padding(.top, 0.75 * em)
      }
    }
    .padding(em)
  }
}

/// A chapter's lessons done by its test, and the one the plan goes on from.
struct TestedOutCard: View {
  @Environment(\.drawingEm) private var em

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: 0.5 * em) {
        DrawnSymbol(name: "checkmark.seal", size: 1.1, weight: .medium)
        DrawnText(
          Text(
            "You passed the test", tableName: "HowItWorks",
            comment:
              "Over a few lessons checked off: the learner proved they know them already."),
          weight: .semibold)
      }
      .foregroundStyle(.successText)
      .padding(.leading, 1.45 * em)

      LessonLinesCard(here: 3)
    }
    .padding(.top, 0.9 * em)
  }
}

/// A mock exam in progress: its clock, how far in it is and a question with an answer picked,
/// unmarked.
struct MockCard: View {
  private static let picked = 1

  @Environment(\.drawingEm) private var em
  @Environment(\.drawingFill) private var fill

  var body: some View {
    VStack(alignment: .leading, spacing: em) {
      HStack(spacing: em) {
        Capsule()
          .fill(Color(.foreground).opacity(0.15))
          .overlay {
            LeadingShare(share: 0.34, base: Capsule()).fill(Color(.foreground))
          }
          .frame(height: 0.375 * em)

        HStack(spacing: 0.375 * em) {
          DrawnSymbol(name: "timer", size: 1.1, weight: .medium)
          DrawnText(Text(verbatim: "1:42:08").monospacedDigit(), weight: .semibold)
        }
        .fixedSize()
      }

      VStack(alignment: .leading, spacing: 0.5 * em) {
        TextLine(share: 0.96, color: Color(.foreground).opacity(0.6))
        TextLine(share: 0.7, color: Color(.foreground).opacity(0.6))
      }

      VStack(spacing: 0.5 * em) {
        ForEach(Array(AnswerLines.shares.enumerated()), id: \.offset) { index, share in
          answer(share: share, isPicked: index == Self.picked)
        }
      }
    }
    .padding(1.25 * em)
  }

  private func answer(share: Double, isPicked: Bool) -> some View {
    let box = RoundedRectangle(cornerRadius: 0.6 * em, style: .continuous)

    return TextLine(share: share, color: Color(.foreground).opacity(isPicked ? 0.6 : 0.15))
      .padding(.horizontal, 0.875 * em)
      .frame(height: 2.5 * em)
      .background(isPicked ? fill : .clear, in: box)
      .overlay {
        box.strokeBorder(
          isPicked ? Color(.foreground) : StagePaint.line,
          lineWidth: (isPicked ? 0.125 : 0.0625) * em)
      }
  }
}

/// A chapter on one page: its subject in the middle and a branch for each main idea.
struct MapCard: View {
  private struct Branch {
    let color: Color
    let side: Double
    let y: Double
    let leaves: [Double]
  }

  private static let box = CGSize(width: 300, height: 184)
  private static let center = CGPoint(x: 150, y: 92)
  private static let branches = [
    Branch(color: .vizAccent, side: -1, y: 27, leaves: [14, 40]),
    Branch(color: .vizSecondary, side: -1, y: 155, leaves: [142, 168]),
    Branch(color: .success, side: 1, y: 27, leaves: [14, 40]),
    Branch(color: .destructive, side: 1, y: 155, leaves: [142, 168]),
  ]

  @Environment(\.drawingEm) private var em

  var body: some View {
    Canvas { context, size in
      context.scaleBy(x: size.width / Self.box.width, y: size.height / Self.box.height)

      for branch in Self.branches {
        draw(branch, in: context)
      }

      context.fill(
        pill(CGRect(x: 104, y: 73, width: 92, height: 38)), with: .color(Color(.foreground)))
      context.fill(
        pill(CGRect(x: 123, y: 88.5, width: 54, height: 7)), with: .color(StagePaint.card))
    }
    .aspectRatio(Self.box.width / Self.box.height, contentMode: .fit)
    .padding(0.75 * em)
  }

  private func pill(_ rect: CGRect) -> Path {
    Path(roundedRect: rect, cornerRadius: rect.height / 2)
  }

  private func draw(_ branch: Branch, in context: GraphicsContext) {
    let node = Self.center.x + branch.side * 72
    let leaf = Self.center.x + branch.side * 112

    for y in branch.leaves {
      var twig = Path()
      twig.move(to: CGPoint(x: node, y: branch.y))
      twig.addQuadCurve(
        to: CGPoint(x: leaf, y: y), control: CGPoint(x: leaf - branch.side * 6, y: branch.y))
      context.stroke(
        twig, with: .color(branch.color.opacity(0.5)),
        style: StrokeStyle(lineWidth: 2, lineCap: .round))
      context.fill(
        pill(CGRect(x: branch.side > 0 ? leaf : leaf - 32, y: y - 3.5, width: 32, height: 7)),
        with: .color(Color(.foreground).opacity(0.15)))
    }

    var bough = Path()
    bough.move(to: Self.center)
    bough.addCurve(
      to: CGPoint(x: node, y: branch.y),
      control1: CGPoint(x: Self.center.x + branch.side * 20, y: branch.y),
      control2: CGPoint(x: Self.center.x + branch.side * 30, y: branch.y))
    context.stroke(
      bough, with: .color(branch.color), style: StrokeStyle(lineWidth: 3, lineCap: .round))
    context.fill(
      pill(CGRect(x: node - 27, y: branch.y - 10, width: 54, height: 20)),
      with: .color(branch.color))
    context.fill(
      pill(CGRect(x: node - 15, y: branch.y - 2.5, width: 30, height: 5)),
      with: .color(StagePaint.card))
  }
}

/// The learner's buddy and the Trickster, face to face.
struct DuelCard: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(\.drawingEm) private var em

  var body: some View {
    HStack(alignment: .bottom, spacing: em) {
      BuddyFigure(
        look: learner.summary.value?.buddy ?? BuddyLook(), height: 10.5 * em, expression: .happy)
      TricksterCharacter()
        .frame(width: 11 * em, height: 11 * em)
    }
    .environment(\.celebrates, false)
    .frame(maxWidth: .infinity)
    .padding(.horizontal, em)
    .padding(.vertical, 1.5 * em)
  }
}

/// A certificate with nobody's name on it yet.
struct CertificateCard: View {
  @Environment(\.drawingEm) private var em

  var body: some View {
    VStack(spacing: 0.875 * em) {
      DrawnSymbol(name: "rosette", size: 3)
        .foregroundStyle(.success)
      line(0.62, height: 0.75, opacity: 0.6)
      line(0.84)
      line(0.46)
    }
    .padding(.horizontal, 1.5 * em)
    .padding(.vertical, 1.75 * em)
    .overlay {
      RoundedRectangle(cornerRadius: 0.75 * em, style: .continuous)
        .strokeBorder(StagePaint.line, lineWidth: 0.125 * em)
    }
    .padding(em)
  }

  private func line(_ share: Double, height: Double = 0.5, opacity: Double = 0.15) -> some View {
    Capsule()
      .fill(Color(.foreground).opacity(opacity))
      .frame(width: 18 * share * em, height: height * em)
  }
}

/// Two ways to say one thing, both right.
struct OwnWordsCard: View {
  private static let answers: [LocalizedStringResource] = [
    .init(
      "I’d like a coffee, please.", table: "HowItWorks",
      comment:
        "One of two ways to ask for the same thing in a café, both right. Use two everyday ways in your language."
    ),
    .init(
      "Can I have a coffee?", table: "HowItWorks",
      comment:
        "The other of two ways to ask for the same thing in a café, both right. Use two everyday ways in your language."
    ),
  ]

  @Environment(\.drawingEm) private var em

  var body: some View {
    let box = RoundedRectangle(cornerRadius: 0.6 * em, style: .continuous)

    VStack(alignment: .leading, spacing: 0.75 * em) {
      DrawnText(
        Text(
          "Ask for a coffee", tableName: "HowItWorks",
          comment: "An exercise of a language lesson, answered from memory: what to say."),
        weight: .medium)

      ForEach(Array(Self.answers.enumerated()), id: \.offset) { _, answer in
        HStack(spacing: 0.75 * em) {
          DrawnText(Text(answer), weight: .semibold)
            .frame(maxWidth: .infinity, alignment: .leading)
          DrawnSymbol(name: "checkmark", size: 0.95, weight: .semibold)
            .foregroundStyle(.success)
        }
        .padding(.horizontal, em)
        .padding(.vertical, 0.875 * em)
        .background(Color.success.opacity(0.15), in: box)
        .overlay { box.strokeBorder(Color.success, lineWidth: 0.125 * em) }
      }
    }
    .padding(1.25 * em)
  }
}
