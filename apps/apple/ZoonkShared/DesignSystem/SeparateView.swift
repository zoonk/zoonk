import SwiftUI

/// Builds a large part of a screen in a view of its own. Built in place, it's one value that SwiftUI
/// copies on the stack at each step of the layout around it, and an iPhone's main thread has 1 MB:
/// Learn took more than that on iOS 26, which closed the app as it opened.
struct SeparateView<Content: View>: View {
  @ViewBuilder let content: () -> Content

  var body: some View { content() }
}
