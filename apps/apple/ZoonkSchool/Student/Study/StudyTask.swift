import SwiftUI

/// The frame of what a student does over the whole window: its title, the way out, and the menu of
/// everything they do.
struct StudyTask<Content: View>: View {
  @Environment(\.dismiss) private var dismiss

  var title: String?
  /// What VoiceOver calls it, when the title alone doesn't say.
  var titleName: String?
  var titleStyle = TypeStyle.rowTitle
  var signing: SigningChoice?
  @ViewBuilder let content: Content

  var body: some View {
    NavigationStack {
      content
        .background(Color(.background).ignoresSafeArea())
        .taskTitle(
          title.map {
            Text(withSigns: $0).accessibilityLabel(Text(verbatim: titleName ?? $0))
          }, name: Text(withSigns: titleName ?? title ?? ""), style: titleStyle,
          reservesActions: true
        )
        .taskClose {
          Button {
            dismiss()
          } label: {
            Label {
              Text(
                "Close", tableName: "Study",
                comment: "Leaves a task for the page under it.")
            } icon: {
              Image(systemName: "xmark")
            }
          }
          .leavesOnEscape()
        }
        .signButton(signing)
        .taskOptions(label: Text("Screen options", tableName: "Player")) {
          StudyMenuItems(signing: signing)
        }
    }
  }
}

/// In the menu of everything a student does, whatever they're in the middle of.
struct StudyMenuItems: View {
  var signing: SigningChoice?

  var body: some View {
    if let signing { SigningItem(choice: signing) }
    TalkItem()
  }
}

/// A student's own lines in the account's menu.
struct StudentMenuItems: View {
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolSessions.self) private var sessions

  var body: some View {
    // A buddy is there to do lessons with.
    if sessions.here.school?.hasLessons != false {
      Button {
        router.show(sheet: BuddySheet())
      } label: {
        Label {
          Text("Your buddy", tableName: "Buddy", comment: "Title of the buddy editor")
        } icon: {
          Image(systemName: "face.smiling")
        }
      }
    }
    TalkItem()
  }
}

struct TalkItem: View {
  @Environment(SchoolRouter.self) private var router

  var body: some View {
    Button {
      router.open(AskToTalkPage())
    } label: {
      Label {
        Text(AskToTalkPage.title)
      } icon: {
        Image(systemName: "heart")
      }
    }
  }
}

/// What stands where a task would be while it isn't here: on its way, not reached, or not theirs.
struct StudyNotRead<Value: Equatable & Sendable>: View {
  let read: Resource<Value>
  /// One answer for what isn't there and what isn't this student's.
  let gone: () -> LocalizedStringResource

  init(
    read: Resource<Value>,
    gone: @escaping () -> LocalizedStringResource = {
      LocalizedStringResource("Page not found", table: "Study")
    }
  ) {
    self.read = read
    self.gone = gone
  }

  var body: some View {
    Group {
      switch read.state {
      case .failed(.notFound):
        StudyStop(title: gone(), symbol: "exclamationmark.circle")
      case .failed(let error):
        StudyTask {
          PageNotRead(error: error) { await read.refresh() }
        }
      case .idle, .loading, .loaded, .empty:
        StudyTask { PageLoading() }
      }
    }
    .loads(read, refreshable: false)
  }
}

/// One line where the work would be, and the way on.
struct StudyStop<Action: View>: View {
  let title: LocalizedStringResource
  let symbol: String
  @ViewBuilder let action: Action

  var body: some View {
    StudyTask {
      GateScreen(title: Text(title), symbol: symbol)
        .lonePage()
        .bottomBar { action }
    }
  }
}

extension StudyStop where Action == ToToday {
  init(title: LocalizedStringResource, symbol: String) {
    self.init(title: title, symbol: symbol) { ToToday() }
  }
}

/// Leaves what's on the screen for the day.
struct ToToday: View {
  @Environment(SchoolRouter.self) private var router

  var body: some View {
    Button {
      router.open(.today)
    } label: {
      Text(SchoolPlace.today.title)
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
  }
}
