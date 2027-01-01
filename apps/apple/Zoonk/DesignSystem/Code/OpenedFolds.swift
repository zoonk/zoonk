import SwiftUI

/// The folded lines someone opened, by their block and the line each fold starts at.
@MainActor
@Observable
final class OpenedFolds {
  private var opened: [FencedCode: Set<Int>] = [:]

  func folds(in block: FencedCode, count: Int) -> [ClosedRange<Int>] {
    let opened = opened[block] ?? []
    return CodeFolds.list(count: count, marked: block.marked)
      .filter { !opened.contains($0.lowerBound) }
  }

  func open(_ fold: ClosedRange<Int>, in block: FencedCode) {
    opened[block, default: []].insert(fold.lowerBound)
  }
}

extension EnvironmentValues {
  @Entry var openedFolds: OpenedFolds?
}

extension View {
  /// Turning the device lays a screen out again, and what someone opened on it stays open.
  func keepsOpenedFolds() -> some View { modifier(KeepsOpenedFolds()) }
}

private struct KeepsOpenedFolds: ViewModifier {
  @State private var opened = OpenedFolds()

  func body(content: Content) -> some View {
    content.environment(\.openedFolds, opened)
  }
}
