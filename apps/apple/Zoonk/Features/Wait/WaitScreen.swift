import SwiftUI

struct WaitReady {
  let label: Text
  let action: () -> Void
}

struct WaitSteps {
  let show: () -> Void
}

extension EnvironmentValues {
  /// Nil where the strip has no steps to show.
  @Entry var showWaitSteps: WaitSteps?
}

/// Main's `WaitLessons`, one screen for every wait: what it waits for leads (the goal's name and the
/// strip), and "Play a lesson now" in the bar opens the lessons ready to play, so there's a real
/// lesson to play meanwhile. A press on the strip shows the work's steps in a sheet.
struct WaitScreen<Strip: View, Progress: View, Extra: View>: View {
  /// A goal's wait offers the goal's own ready lessons, which leave its course out.
  let tried: TriedLesson
  let stepsTitle: Text
  var ready: WaitReady?
  var extraNote: BarNote?
  @ViewBuilder let strip: () -> Strip
  @ViewBuilder let progress: () -> Progress
  /// More of the screen's own actions, under the main one in the bar.
  @ViewBuilder var extra: () -> Extra

  @State private var showsSteps = false

  var body: some View {
    ZoonkList {
      Section {
        strip()
          .environment(\.showWaitSteps, WaitSteps { showsSteps = true })
      }
      .listRowSeparator(.hidden)
    }
    .bottomBar(note: extraNote) {
      VStack(spacing: 12) {
        if let ready {
          Button(action: ready.action) {
            ready.label
          }
          .buttonStyle(.mainAction)
          .buttonSizing(.flexible)
          .keyboardShortcut(.defaultAction)
        } else if let goalID = tried.goalID {
          PlayLessonNowButton(goalID: goalID)
        }

        extra()
      }
    }
    .environment(\.barHoldsMainAction, ready != nil)
    .presentsSheet(isPresented: $showsSteps) {
      DetailsSheet(title: stepsTitle) {
        progress()
      }
      .zoonkSheet()
    }
  }
}

extension WaitScreen where Extra == EmptyView {
  init(
    tried: TriedLesson,
    stepsTitle: Text,
    ready: WaitReady? = nil,
    extraNote: BarNote? = nil,
    @ViewBuilder strip: @escaping () -> Strip,
    @ViewBuilder progress: @escaping () -> Progress
  ) {
    self.init(
      tried: tried, stepsTitle: stepsTitle, ready: ready, extraNote: extraNote, strip: strip,
      progress: progress, extra: { EmptyView() })
  }
}
