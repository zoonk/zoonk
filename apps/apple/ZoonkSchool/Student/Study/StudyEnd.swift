import SwiftUI

/// Where a lesson or a practice ends: what they did and what's next. No score, no prize and nothing
/// to come back for.
struct StudyEnd<Title: PageTitleSource, Content: View>: View {
  let title: Title
  @ViewBuilder let content: Content

  init(title: Title, @ViewBuilder content: () -> Content) {
    self.title = title
    self.content = content()
  }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 32) {
        VStack(alignment: .leading, spacing: 24) {
          BuddyCheer()

          title.pageTitleText
            .typeStyle(.heroTitle)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
        }

        content
      }
      .taskColumn(alignment: .leading)
    }
  }
}

extension StudyEnd where Content == StudyEndMarks {
  init(title: Title, marks: StudyMarks?, next: String? = nil) {
    self.init(title: title) { StudyEndMarks(marks: marks, next: next) }
  }
}

/// Each answer is one mark, so the row is as long as what they did.
struct StudyEndMarks: View {
  let marks: StudyMarks?
  let next: String?

  var body: some View {
    if let marks {
      VStack(alignment: .leading, spacing: 20) {
        row(marks.right, symbol: "checkmark", color: Color(.success)) {
          Text(
            "\(marks.right) right answers", tableName: "Lesson",
            comment:
              "How many of a finished lesson’s answers were right, under a check mark for each")
        }
        row(marks.wrong, symbol: "arrow.counterclockwise", color: Color(.warning)) {
          Text(
            "\(marks.wrong) to see again", tableName: "Lesson",
            comment:
              "How many of a finished lesson’s answers weren’t right yet, under a mark for each")
        }
        row(marks.waiting, symbol: "envelope", color: Color(.foreground)) {
          Text(
            "\(marks.waiting) for your teacher", tableName: "Lesson",
            comment:
              "How many written answers at a lesson’s end wait for the teacher to read them, under an envelope for each"
          )
        }
      }
    }

    if let next {
      VStack(alignment: .leading, spacing: 4) {
        Text("Next lesson", tableName: "Player")
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        Text(withSigns: next)
          .typeStyle(.rowTitle)
      }
      .accessibilityElement(children: .combine)
    }
  }

  @ViewBuilder
  private func row(
    _ count: Int, symbol: String, color: Color, @ViewBuilder label: () -> Text
  ) -> some View {
    if count > 0 {
      VStack(alignment: .leading, spacing: 8) {
        FlowLayout(spacing: 6) {
          ForEach(0..<count, id: \.self) { _ in
            Image(systemName: symbol)
              .typeStyle(.note.weight(.bold))
              .foregroundStyle(Color(.background))
              .frame(width: 28, height: 28)
              .background(color, in: .circle)
          }
        }
        .accessibilityHidden(true)

        label()
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    }
  }
}

struct DoneLabel: View {
  static let words = Text(
    "Done", tableName: "Lesson", comment: "[button] Leaves a finished lesson.")

  var body: some View { Self.words }
}
