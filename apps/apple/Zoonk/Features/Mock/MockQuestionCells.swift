import SwiftUI

/// Main's `QuestionCell`: a question's number on the mock's question map and its answer sheet. An
/// answered one is filled, amber when it's marked "Not sure"; a blank one stays blank, so a mark
/// never hides an answer still missing. The current one has a bar under its number and every marked
/// one its bookmark.
struct MockQuestionCell: View {
  @Environment(\.colorSchemeContrast) private var contrast
  let run: MockRun
  let index: Int
  let question: MockQuestion
  let onPick: (Int) -> Void

  var body: some View {
    let answered = run.isCountedAsAnswered(question.itemId)
    let unsure = run.drafts[question.itemId]?.unsure ?? false
    let isCurrent = index == run.position
    let canOpen = run.moves.canOpen(index) && !run.timeUp
    let shape = RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)

    Button {
      onPick(index)
    } label: {
      mark
        .typeStyle(.data)
        .foregroundStyle(answered || isCurrent ? Color(.foreground) : .mutedForeground)
        // Room under the number for the current one's bar, however large the text.
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, minHeight: 44)
        .background(fill(answered: answered, unsure: unsure), in: shape)
        .overlay {
          if !answered {
            shape.strokeBorder(Color.border)
          } else if unsure, contrast == .increased {
            shape.strokeBorder(Color.warning, lineWidth: 2)
          }
        }
        .overlay(alignment: .bottom) {
          if isCurrent {
            Capsule()
              .fill(Color(.foreground))
              .frame(height: 2)
              .padding(.horizontal, 12)
              .padding(.bottom, 6)
          }
        }
        .overlay(alignment: .topTrailing) {
          if unsure {
            Image(systemName: "bookmark.fill")
              .typeStyle(.small)
              .imageScale(.small)
              .foregroundStyle(.warning)
              .padding(.trailing, 6)
          }
        }
        .contentShape(shape)
    }
    .buttonStyle(.plain)
    .disabled(!canOpen)
    .opacity(canOpen ? 1 : 0.4)
    .accessibilityLabel(unsure ? MockLabels.unsureCell(name) : Text(name))
    .accessibilityValue(answered ? MockLabels.answeredMark : MockLabels.blankMark)
    .accessibilityAddTraits(isCurrent ? .isSelected : [])
  }

  /// A written question's pen, with its number where the written test has several.
  @ViewBuilder
  private var mark: some View {
    if question.format == .essay {
      HStack(spacing: 2) {
        Image(systemName: "pencil.line")
        if let place = run.writtenTestPlace(of: question) {
          Text(verbatim: String(place.number))
        }
      }
    } else {
      Text(verbatim: String(question.number))
        .monospacedDigit()
    }
  }

  private var name: String {
    question.format == .essay
      ? MockLabels.writtenPlace(question.writing, area: question.area)
      : String(
        localized: "Question \(question.number)", table: "Mock", locale: .appLanguage,
        comment: "A question by number")
  }

  private func fill(answered: Bool, unsure: Bool) -> Color {
    if answered, unsure { return Color.warning.opacity(0.14) }
    return answered ? .selectedTint : .clear
  }
}

/// Main's `MockQuestionMap`: the section's questions in a row under the question, to go back to one
/// without opening the answer sheet. Cells share the row's width and scroll sideways once they reach
/// their least width, keeping the current one in view.
struct MockQuestionMap: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var width: CGFloat = 0
  let run: MockRun

  private static let gap: CGFloat = 8
  private static let leastCell: CGFloat = 44

  var body: some View {
    let count = CGFloat(max(run.questions.count, 1))
    let cell = max(Self.leastCell, (width + Self.gap) / count - Self.gap)

    ScrollViewReader { proxy in
      ScrollView(.horizontal) {
        HStack(spacing: Self.gap) {
          ForEach(Array(run.questions.enumerated()), id: \.element.id) { index, question in
            MockQuestionCell(run: run, index: index, question: question) { run.go(to: $0) }
              .frame(width: cell)
              .id(index)
          }
        }
        .padding(.vertical, 1)
      }
      .scrollIndicators(.hidden)
      .onGeometryChange(for: CGFloat.self) {
        $0.size.width
      } action: {
        width = $0
      }
      .onChange(of: run.position, initial: true) { _, position in
        withAnimation(reduceMotion ? nil : .default) { proxy.scrollTo(position) }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(MockLabels.questions)
  }
}
