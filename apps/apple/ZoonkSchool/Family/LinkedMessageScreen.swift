import SwiftUI
import ZoonkSchoolsAPI

/// One message somebody opened by its link, with what's read by it kept apart from the app's own.
@MainActor
final class LinkedMessage: Identifiable {
  /// Where somebody goes from the message.
  enum Past {
    /// All their children, or one's report.
    case all(schoolID: String, report: String?)
    /// The link is too old or its messages were stopped: a code opens what it did.
    case ended
    /// It opens nothing, so the way in that needs no link is left.
    case gone
  }

  /// The server takes which message it is from the link, whatever is named.
  static let itsOwn = "00000000-0000-0000-0000-000000000000"

  let link: MessageLink
  let messages: FamilyMessages
  let flow: AnswerFlow
  let stopping = OneChange()
  private var isOpened = false

  init(_ held: String, client: SchoolsClient) {
    link = MessageLink(held)
    messages = FamilyMessages(client: client, cache: SessionCache(session: link), link: link)
    flow = AnswerFlow(messages.answering(Self.itsOwn))
  }

  /// It's in front of them now, which the school sees.
  func open() async {
    guard !isOpened else { return }
    isOpened = true
    await messages.opened(Self.itsOwn)
  }
}

/// The one message a link opens, with no code and nobody signed in.
struct LinkedMessageScreen: View {
  let message: LinkedMessage
  let close: () -> Void
  let open: (LinkedMessage.Past) -> Void

  var body: some View {
    let read = message.messages.message(LinkedMessage.itsOwn)

    NavigationStack {
      Group {
        if message.link.state == .gone {
          QuestionPage(
            LocalizedStringResource(
              "This message isn’t here anymore", table: "Family",
              comment:
                "A message's link opens nothing: it was taken back, or isn't theirs to read."),
            kind: .message
          ) {
            EmptyView()
          }
          .bottomBar {
            Button {
              open(.gone)
            } label: {
              Text("Send me a code", tableName: "Enter")
            }
            .buttonStyle(.mainAction)
          }
        } else {
          switch read.state {
          case .loaded(let seen): OpenedMessage(message: message, seen: seen, open: open)
          case .failed where message.link.state == .open: PageNotRead(read)
          case .empty, .failed, .idle, .loading: PageLoading()
          }
        }
      }
      .loads(read)
      .navigationTitle(
        Text(
          "A message from your school", tableName: "Family",
          comment:
            "The title of the page a school's message opens. It says nothing of the child.")
      )
      .toolbarTitleDisplayMode(.inline)
      .toolbar(removing: read.value == nil ? .title : nil)
      .toolbar {
        ToolbarItem(placement: .topBarTrailing) { Button(role: .close, action: close) }
      }
    }
    .failureScreen(.message)
    .onChange(of: message.link.state, initial: true) { _, state in
      if state == .ended { open(.ended) }
    }
  }
}

private struct OpenedMessage: View {
  let message: LinkedMessage
  let seen: SeenMessage
  let open: (LinkedMessage.Past) -> Void

  @State private var isStopped = false

  var body: some View {
    ZoonkList {
      Section {
        QuestionView(message: seen, messages: message.messages, flow: message.flow) {
          open(.all(schoolID: seen.schoolId, report: $0))
        }
        .listBlock()

        VStack(alignment: .leading, spacing: 4) {
          Button {
            open(.all(schoolID: seen.schoolId, report: nil))
          } label: {
            Text(verbatim: seen.ours.allChildren)
              .multilineTextAlignment(.leading)
              .wordedIn(seen.language)
          }

          stop
        }
        .buttonStyle(.ghost.onEdge(.leading))
        .controlSize(.large)
        .listBlock()
      }
    }
    .toolbar {
      SchoolTitle(
        school: ClassNumbers.School(
          name: seen.school.name, color: seen.school.color,
          crestURL: seen.school.crestUrl.flatMap { URL(string: $0) }))
    }
    .task { await message.open() }
    .onVisitEnd {
      message.flow.leave()
      message.stopping.leave()
    }
  }

  /// "Stop" on the very page the message opened, and back again with one tap in the same place.
  @ViewBuilder private var stop: some View {
    if isStopped {
      HStack(spacing: 8) {
        Text(
          "Stopped", tableName: "Family",
          comment:
            "The school's messages no longer come to this phone or address, by the family's own tap."
        )
        .typeStyle(.button)
        .foregroundStyle(.mutedForeground)

        BusyButton(isBusy: message.stopping.running != nil) {
          set(false)
        } label: {
          Text("Undo", tableName: "Family").fixedSize()
        }
        .buttonStyle(.ghost)
      }
      .announcesAlert(String(localized: "Stopped", table: "Family"))
    } else {
      BusyButton(isBusy: message.stopping.running != nil) {
        set(true)
      } label: {
        Text(verbatim: seen.ours.stop)
          .multilineTextAlignment(.leading)
          .wordedIn(seen.language)
      }
      .buttonTone(.quiet)
    }

    if message.stopping.problem != nil { FailureLine(message: AnswerProblem.notSent.words) }
  }

  private func set(_ stops: Bool) {
    message.stopping.run("stop", stops) {
      await message.messages.stop(stops, LinkedMessage.itsOwn, key: $0)
    } then: { _ in
      isStopped = stops
    }
  }
}
