import SwiftUI

/// A lesson in Your lessons: its title, with its chapter under it, on both tabs (main's
/// `LessonRowText`).
struct LessonRowText: View {
  let title: String
  let chapterTitle: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(title)
        .foregroundStyle(.primary)

      if let chapterTitle {
        Text(chapterTitle)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
