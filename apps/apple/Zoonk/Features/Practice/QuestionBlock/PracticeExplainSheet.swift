import SwiftUI

/// Explain over a practice task, which shows one sheet at a time: the buddy's button in its foot
/// closes Explain and opens the buddy once Explain has gone.
struct PracticeExplainSheet<Content: View, Bar: View>: View {
  let close: () -> Void
  @ViewBuilder let content: Content
  @ViewBuilder let bar: Bar

  @Environment(AppRouter.self) private var router
  @Environment(\.isWideBar) private var isWideBar
  @State private var next: AppSheet?

  var body: some View {
    VerdictExplainSheet(close: close) {
      content
    } bar: {
      bar
        .environment(\.practiceBarIsWide, isWideBar)
        .environment(
          \.opensTutor,
          OpenTutorAction { sheet in
            next = sheet
            close()
          })
    }
    .onDisappear {
      if let next {
        router.present(next)
      }
    }
  }
}
