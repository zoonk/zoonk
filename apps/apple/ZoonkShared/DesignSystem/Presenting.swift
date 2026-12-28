import SwiftUI

/// SwiftUI's sheets, covers and popovers, for content that reads the environment. On a Mac, SwiftUI
/// draws the content once before giving it the presenter's environment, and a view that reads a store
/// there closes the app. These wait for it. `scripts/presenting.test.mts` keeps screens on them.
extension View {
  func presentsSheet<Item: Identifiable>(
    item: Binding<Item?>, onDismiss: (() -> Void)? = nil,
    @ViewBuilder content: @escaping (Item) -> some View
  ) -> some View {
    sheet(item: item, onDismiss: onDismiss) { item in
      PresentedContent { content(item) }
    }
    .environment(\.reachesPresented, true)
  }

  func presentsSheet(
    isPresented: Binding<Bool>, onDismiss: (() -> Void)? = nil,
    @ViewBuilder content: @escaping () -> some View
  ) -> some View {
    sheet(isPresented: isPresented, onDismiss: onDismiss) {
      PresentedContent { content() }
    }
    .environment(\.reachesPresented, true)
  }

  func presentsCover<Item: Identifiable>(
    item: Binding<Item?>, onDismiss: (() -> Void)? = nil,
    @ViewBuilder content: @escaping (Item) -> some View
  ) -> some View {
    fullScreenCover(item: item, onDismiss: onDismiss) { item in
      PresentedContent { content(item) }
    }
    .environment(\.reachesPresented, true)
  }

  func presentsCover(
    isPresented: Binding<Bool>, onDismiss: (() -> Void)? = nil,
    @ViewBuilder content: @escaping () -> some View
  ) -> some View {
    fullScreenCover(isPresented: isPresented, onDismiss: onDismiss) {
      PresentedContent { content() }
    }
    .environment(\.reachesPresented, true)
  }

  func presentsPopover<Item: Identifiable>(
    item: Binding<Item?>, @ViewBuilder content: @escaping (Item) -> some View
  ) -> some View {
    popover(item: item) { item in
      PresentedContent { content(item) }
    }
    .environment(\.reachesPresented, true)
  }

  func presentsPopover(
    isPresented: Binding<Bool>, attachmentAnchor: PopoverAttachmentAnchor = .rect(.bounds),
    arrowEdge: Edge? = nil, @ViewBuilder content: @escaping () -> some View
  ) -> some View {
    popover(isPresented: isPresented, attachmentAnchor: attachmentAnchor, arrowEdge: arrowEdge) {
      PresentedContent { content() }
    }
    .environment(\.reachesPresented, true)
  }
}

extension EnvironmentValues {
  /// Set where the content is presented from, so the content sees it once the rest arrived too.
  @Entry fileprivate var reachesPresented = false
}

private struct PresentedContent<Content: View>: View {
  @Environment(\.reachesPresented) private var environmentArrived
  @ViewBuilder let content: Content

  var body: some View {
    if environmentArrived {
      content
    }
  }
}
