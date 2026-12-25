import SwiftUI

/// A tool that needs a run or a start before it can be checked puts that action in the screen's
/// bottom bar, where Check is, until there's something to check: one main action at a time.
@MainActor
@Observable
final class CanvasAction {
  struct Press {
    let title: LocalizedStringResource
    var isDisabled = false
    let run: @MainActor () -> Void
  }

  fileprivate(set) var press: Press?
  /// The canvas that set it: one that's replaced leaves after its replacement has arrived.
  @ObservationIgnored fileprivate var owner: UUID?
}

extension View {
  /// The canvas's own action, in the bar. Where the screen has no bar for it, such as the
  /// tutor's chat, it sits under the canvas.
  func canvasAction(_ press: CanvasAction.Press?) -> some View {
    modifier(CanvasActionInBar(press: press))
  }
}

private struct CanvasActionInBar: ViewModifier {
  private struct Shown: Equatable {
    let title: LocalizedStringResource?
    let isDisabled: Bool
  }

  @Environment(CanvasAction.self) private var bar: CanvasAction?
  @State private var id = UUID()
  let press: CanvasAction.Press?

  func body(content: Content) -> some View {
    if let bar {
      content
        .onChange(
          of: Shown(title: press?.title, isDisabled: press?.isDisabled ?? false), initial: true
        ) {
          bar.press = press
          bar.owner = id
        }
        .onDisappear {
          if bar.owner == id { bar.press = nil }
        }
    } else {
      VStack(alignment: .leading, spacing: 16) {
        content
        if let start = press {
          Button(action: start.run) { Text(start.title) }
            .buttonStyle(.mainAction)
            .controlSize(.large)
            .disabled(start.isDisabled)
        }
      }
    }
  }
}
