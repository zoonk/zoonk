import SwiftUI

extension EnvironmentValues {
  /// The plan so far, beside a step in main's wide layout; nil until there's a goal.
  @Entry var onboardingAside: [PlanFact]?
}

extension View {
  /// Main's onboarding column, 40rem, with the aside beside it where two panes fit.
  func onboardingColumn() -> some View {
    modifier(OnboardingColumn { EmptyView() })
  }

  /// `lead` is the aside's first block, above the plan so far: a wait's progress.
  func onboardingColumn<Lead: View>(@ViewBuilder lead: @escaping () -> Lead) -> some View {
    modifier(OnboardingColumn(lead: lead))
  }
}

private struct OnboardingColumn<Lead: View>: ViewModifier {
  @ViewBuilder let lead: () -> Lead

  @Environment(\.onboardingAside) private var aside

  func body(content: Content) -> some View {
    OnboardingPaneColumn(isAvailable: aside != nil) {
      if let aside {
        PlanSoFar(facts: aside, lead: lead)
      }
    } content: { _ in
      content
    }
  }
}

/// Main's onboarding column with `pane` in the aside's place, for a step that shows its own facts
/// there. `content` learns whether the pane is beside it, to show them itself when it isn't.
struct OnboardingPaneColumn<Pane: View, Content: View>: View {
  var isAvailable = true
  @ViewBuilder let pane: () -> Pane
  @ViewBuilder let content: (_ isBeside: Bool) -> Content

  @Environment(\.windowWidth) private var windowWidth
  /// Read outside the pane, which narrows the bar: a wide window keeps the actions on one line.
  @Environment(\.isWideBar) private var isWideBar

  var body: some View {
    PaneBeside(
      isAvailable: isAvailable, paneEdge: .trailing, primaryShare: 0.55,
      pageBreakpointWidth: windowWidth > 0 ? windowWidth : nil, pane: pane
    ) { isBeside in
      content(isBeside).readableColumn(640).lonePage()
    }
  }
}
