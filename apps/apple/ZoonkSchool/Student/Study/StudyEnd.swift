import SwiftUI

/// Where a lesson or a practice ends: what they did and what's next. No score, no prize and nothing
/// to come back for.
struct StudyEnd<Title: PageTitleSource, Content: View, Foot: View>: View {
  let title: Title
  @ViewBuilder let content: Content
  /// Over the buttons.
  @ViewBuilder let foot: Foot

  init(
    title: Title, @ViewBuilder content: () -> Content,
    @ViewBuilder foot: () -> Foot = { EmptyView() }
  ) {
    self.title = title
    self.content = content()
    self.foot = foot()
  }

  var body: some View {
    MiddleColumn {
      BuddyCheer()

      title.pageTitleText
        .typeStyle(.heroTitle)
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityAddTraits(.isHeader)

      content
    } foot: {
      foot
    }
  }
}

/// A few things in the middle of the screen, which scroll when the words are large, and what stands
/// over the buttons.
struct MiddleColumn<Content: View, Foot: View>: View {
  @ViewBuilder let content: Content
  @ViewBuilder let foot: Foot

  init(@ViewBuilder content: () -> Content, @ViewBuilder foot: () -> Foot = { EmptyView() }) {
    self.content = content()
    self.foot = foot()
  }

  var body: some View {
    FillingScrollView(fillsHeight: true, centersContent: true) {
      VStack(spacing: 24) {
        Spacer(minLength: 0)
        content
        Spacer(minLength: 0)
        foot
      }
      .taskColumn()
    }
    .scrollBounceBehavior(.basedOnSize)
  }
}

/// Each answer is one mark, so the row is as long as what they did. How many of each is said by
/// VoiceOver.
struct StudyEndMarks: View {
  private struct Mark {
    let count: Int
    let symbol: String
    let color: Color
    let label: Text
  }

  let marks: StudyMarks

  private var all: [Mark] {
    [
      Mark(
        count: marks.right, symbol: "checkmark", color: Color(.success),
        label: Text(
          "\(marks.right) right answers", tableName: "Lesson",
          comment:
            "How many of a finished lesson’s answers were right, under a check mark for each")),
      Mark(
        count: marks.wrong, symbol: "arrow.counterclockwise", color: Color(.warning),
        label: Text(
          "\(marks.wrong) to see again", tableName: "Lesson",
          comment:
            "How many of a finished lesson’s answers weren’t right yet, under a mark for each")),
      Mark(
        count: marks.waiting, symbol: "envelope", color: Color(.foreground),
        label: Text(
          "\(marks.waiting) for your teacher", tableName: "Lesson",
          comment:
            "How many written answers at a lesson’s end wait for the teacher to read them, under an envelope for each"
        )),
    ].filter { $0.count > 0 }
  }

  var body: some View {
    FlowLayout(spacing: 6, alignment: .center) {
      ForEach(all, id: \.symbol) { mark in
        ForEach(0..<mark.count, id: \.self) { index in
          Image(systemName: mark.symbol)
            .typeStyle(.note.weight(.bold))
            // Its circle keeps its size, and VoiceOver says how many.
            .dynamicTypeSize(.large)
            .foregroundStyle(Color(.background))
            .frame(width: 28, height: 28)
            .background(mark.color, in: .circle)
            .accessibilityRepresentation { if index == 0 { mark.label } }
        }
      }
    }
  }
}

struct DoneLabel: View {
  static let words = Text(
    "Done", tableName: "Lesson", comment: "[button] Leaves a finished lesson.")

  var body: some View { Self.words }
}
