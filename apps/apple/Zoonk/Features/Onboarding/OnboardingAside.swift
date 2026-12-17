import SwiftUI

/// What main's wide layout shows beside an onboarding screen: how it works before there's a goal,
/// the plan so far once there is one.
enum OnboardingAside {
  /// `done`: the steps the learner did, 1 once their goal is read.
  case howItWorks(done: Int)
  case planSoFar([PlanFact])
}

extension EnvironmentValues {
  @Entry var onboardingAside: OnboardingAside?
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
      switch aside {
      case .howItWorks(let done)?:
        HowItWorks(done: done)
      case .planSoFar(let facts)?:
        PlanSoFar(facts: facts, lead: lead)
      case nil:
        EmptyView()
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

  var body: some View {
    PaneBeside(
      isAvailable: isAvailable, paneEdge: .trailing, primaryShare: 0.55,
      pageBreakpointWidth: windowWidth > 0 ? windowWidth : nil, pane: pane
    ) { isBeside in
      content(isBeside).readableColumn(640).lonePage()
    }
  }
}

/// Main's `OnboardingHowItWorks`: the way to a first lesson as the learner's own progress, the
/// steps done checked and muted, the one they're on in medium weight.
private struct HowItWorks: View {
  let done: Int

  @Environment(LearnerSummaryStore.self) private var learner

  var body: some View {
    ZoonkList {
      Section {
        step(
          0,
          Text(
            "Say what you want to achieve", tableName: "Onboarding",
            comment: "How it works, first step: typing a goal"))
        step(
          1,
          Text(
            "Play your first lesson", tableName: "Onboarding",
            comment: "How it works, second step: the learner's first lesson"))
        step(
          2,
          Text(
            "Follow your plan, a few lessons at a time", tableName: "Onboarding",
            comment: "How it works, last step: the plan"))
      } header: {
        SectionTitle(
          Text(
            "How it works", tableName: "Onboarding",
            comment: "Heading over the steps from a goal to its plan"))
      } footer: {
        SectionFooter {
          if learner.summary.value?.identity.isAnonymous ?? true {
            Text(
              "Start free, no account needed.", tableName: "Onboarding",
              comment: "Under onboarding's steps for a visitor or a guest")
          }
        }
      }
    }
  }

  private func step(_ index: Int, _ title: Text) -> some View {
    let isDone = index < done
    let isCurrent = index == done

    return HStack(alignment: .firstTextBaseline, spacing: 12) {
      Group {
        if isDone {
          StatusMark(status: .done)
        } else {
          Text(index + 1, format: .number)
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
            .markColumn()
            .accessibilityHidden(true)
        }
      }

      title
        .fontWeight(isCurrent ? .medium : nil)
        .foregroundStyle(isDone ? Color.mutedForeground : Color(.foreground))
    }
    .accessibilityElement(children: .combine)
    .accessibilityValue(
      isDone
        ? Text(
          LocalizedStringResource(
            "howItWorksStepDone", defaultValue: "Done", table: "Onboarding",
            comment: "[completion-status] How it works: a step the learner did"))
        : Text(verbatim: "")
    )
    .accessibilityAddTraits(isCurrent ? .isSelected : [])
  }
}
