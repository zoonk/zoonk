import SwiftUI

/// A page's state with nothing to list (empty, failed, signed out, nothing to start with): the
/// system's `ContentUnavailableView` with its words in main's `Empty` roles, the title one step
/// above its line, each line no longer than a readable measure. The page keeps its own title over
/// it (`barTitleAfterHero(_:)`); a task's gate, which is the whole screen, is a `GateScreen`.
struct StateMessage<Label: View, Line: View, Actions: View>: View {
  @ViewBuilder let label: Label
  @ViewBuilder let line: Line
  @ViewBuilder let actions: Actions

  init(
    @ViewBuilder label: () -> Label, @ViewBuilder description: () -> Line,
    @ViewBuilder actions: () -> Actions
  ) {
    self.label = label()
    self.line = description()
    self.actions = actions()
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

        Group(subviews: actions) { buttons in
          if !buttons.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
              buttons
            }
            .controlSize(.large)
            // The system leaves almost nothing under a title with no line of its own.
            .padding(.top, Line.self == EmptyView.self ? 16 : 0)
          }
        }
      }
      .frame(maxWidth: 384, alignment: .leading)
    }
  }
}

extension StateMessage where Actions == EmptyView {
  init(@ViewBuilder label: () -> Label, @ViewBuilder description: () -> Line) {
    self.init(label: label, description: description, actions: { EmptyView() })
  }
}

extension StateMessage where Line == EmptyView, Actions == EmptyView {
  init(@ViewBuilder label: () -> Label) {
    self.init(label: label, description: { EmptyView() }, actions: { EmptyView() })
  }
}

extension StateMessage where Line == EmptyView {
  init(@ViewBuilder label: () -> Label, @ViewBuilder actions: () -> Actions) {
    self.init(label: label, description: { EmptyView() }, actions: actions)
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
