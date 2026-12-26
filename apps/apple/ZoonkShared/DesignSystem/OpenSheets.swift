import SwiftUI

/// A window that asks which sheets are open over it.
@MainActor
protocol OpenSheets: AnyObject {
  func count(sheet id: UUID, isOpen: Bool)
}

extension EnvironmentValues {
  @Entry var openSheets: (any OpenSheets)?
}

extension View {
  /// For a sheet's content: its window knows it's open.
  func countsAsOpenSheet() -> some View {
    modifier(CountsAsOpenSheet())
  }
}

private struct CountsAsOpenSheet: ViewModifier {
  @Environment(\.openSheets) private var sheets
  @State private var id = UUID()

  func body(content: Content) -> some View {
    content
      .onAppear { sheets?.count(sheet: id, isOpen: true) }
      .onDisappear { sheets?.count(sheet: id, isOpen: false) }
  }
}
