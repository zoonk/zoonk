import SwiftUI

/// A page's state with nothing to list (empty, failed, signed out, nothing to start with): the
/// system's `ContentUnavailableView` with its words in main's `Empty` roles, the title one step
/// above its line, each line no longer than a readable measure. The page keeps its own title over
/// it (`barTitleAfterHero(_:)`); a task's gate, which is the whole screen, is a `GateScreen`. Its way
/// on is the page's main action, in the page's `bottomBar`, so it takes none of its own.
struct StateMessage<Label: View, Line: View>: View {
  @ViewBuilder let label: Label
  @ViewBuilder let line: Line

  init(@ViewBuilder label: () -> Label, @ViewBuilder description: () -> Line) {
    self.label = label()
    self.line = description()
  }

  var body: some View {
    ContentUnavailableView {
      label
        .labelStyle(StateLabelStyle())
    } description: {
      VStack(alignment: .leading, spacing: 16) {
        line
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .multilineTextAlignment(.leading)
      }
      .frame(maxWidth: 384, alignment: .leading)
    }
  }
}

extension StateMessage where Line == EmptyView {
  init(@ViewBuilder label: () -> Label) {
    self.init(label: label, description: { EmptyView() })
  }
}

/// The state's one mark over its title, in place of the system's larger pair.
private struct StateLabelStyle: LabelStyle {
  func makeBody(configuration: Configuration) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      configuration.icon
        .typeStyle(.section)
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)

      configuration.title
        .typeStyle(.screenTitle)
        .foregroundStyle(Color(.foreground))
        .multilineTextAlignment(.leading)
        .frame(maxWidth: 384, alignment: .leading)
    }
  }
}
