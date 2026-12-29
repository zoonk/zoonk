import SwiftUI

/// A screen with nothing to show but why, such as a lesson that can't open or a call that can't
/// go on: its `StopMessage` at the top of the task's column, and its way on in the screen's bottom
/// bar (`bottomBar`). While `held`, its words keep the tallest room they have
/// had, so a gate that lifts by itself moves nothing.
struct GateScreen<Line: View>: View {
  let title: Text?
  let symbol: String
  var held = false
  @ViewBuilder let line: Line

  var body: some View {
    ScrollView {
      StopMessage(title: title, symbol: symbol, held: held) {
        line
      }
      .taskColumn(alignment: .leading)
    }
  }
}

extension GateScreen where Line == EmptyView {
  init(title: Text?, symbol: String) {
    self.init(title: title, symbol: symbol) { EmptyView() }
  }
}

/// Main's `TaskStopMessage`: what stopped a task, or stands in for a screen it can't show, in the
/// task's own column, start-aligned: its mark, the title and at most one line. A `GateScreen` puts
/// it at the top of a screen of its own; a lesson's screen draws it where its content goes.
struct StopMessage<Line: View>: View {
  let title: Text?
  let symbol: String
  var held = false
  @ViewBuilder let line: Line

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      Image(systemName: symbol)
        .typeStyle(.section)
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)

      HeldSlot(gated: held) {
        VStack(alignment: .leading, spacing: 8) {
          title?
            .typeStyle(.pageTitle)
            .foregroundStyle(Color(.foreground))
            .balancedLines()
            .accessibilityAddTraits(.isHeader)

          line
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
  }
}
