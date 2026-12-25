import QuickLook
import SwiftUI
import ZoonkSchoolsAPI

/// One talk between a family and one of the staff, by any message of it.
struct TalkPage: SchoolPage {
  let deliveryID: String
  /// Its teacher just sent it, and may take it back for the moment it's still here.
  var isJustSent = false

  var failureScreen: FailureScreen { .messages }
  var screen: some View { TalkScreen(deliveryID: deliveryID, isJustSent: isJustSent) }
}

/// Reading it here is what marks it as read. A question of the school's is answered in full above
/// what they wrote.
private struct TalkScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  let deliveryID: String
  let isJustSent: Bool

  var body: some View {
    let read = dependencies.talks.talk(deliveryID)

    Group {
      switch read.state {
      case .loaded(let talk):
        TalkView(
          talk: talk, deliveryID: deliveryID, isJustSent: isJustSent,
          title: talk.other?.name
            ?? sessions.current?.who.schools.first { $0.id == talk.schoolId }?.name ?? "")
      case .failed(.notFound), .empty: NotHere()
      case .failed: PageDidNotLoad(resource: read)
      case .idle, .loading: PageLoading()
      }
    }
    .toolbarTitleDisplayMode(.inline)
    .loads(read)
  }
}

private struct TalkView: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let talk: SeenTalk
  let deliveryID: String
  let isJustSent: Bool
  let title: String

  @State private var writing = TalkWriting()

  private var question: SaidMessage? {
    talk.messages.first { !$0.isMine && AskedMessage.asks($0.kind) }
  }

  var body: some View {
    let question = question
    let said = talk.messages.filter { $0.id != question?.id }
    // A question has its own place to write, under its answers.
    let canWrite = talk.canWrite && question.map { !AskedMessage.hasOwnField($0.kind) } ?? true

    ScrollViewReader { scroll in
      ZoonkList {
        Section {
          PageHeader(title, supporting: about.map { Text(verbatim: $0) })

          if let question {
            AskedInTalk(deliveryID: question.deliveryId, messages: dependencies.familyMessages)
              .id(question.deliveryId)
              .followsBlock()
              .listBlock()
          }
        }

        if !said.isEmpty {
          Section {
            ForEach(said, id: \.id) { one in
              SaidView(said: one, talkTitle: title, timeZone: talk.timeZone)
                .id(one.id)
                .rowInsets(.all, 10)
                .listRowSeparator(.hidden)
            }
          }
        }

        Section { KeptNote().listBlock() }
      }
      // The newest is at the end, where they write.
      .defaultScrollAnchor(question == nil ? .bottom : .top, for: .initialOffset)
      .onChange(of: said.last?.id) { _, last in
        if question == nil, let last { withAnimation { scroll.scrollTo(last, anchor: .bottom) } }
      }
    }
    .barTitleAfterHero(title)
    .offersTakingBack(isJustSent ? deliveryID : nil)
    .bottomSafeAreaBar {
      if canWrite { WriteBar(writing: writing, deliveryID: deliveryID, name: title) }
    }
    .task(id: unread) {
      if !unread.isEmpty { await dependencies.talks.read(unread, of: talk.id) }
    }
    .onVisitEnd { writing.leave() }
  }

  private var unread: [String] {
    talk.messages.filter { !$0.isMine && !$0.isOpened }.map(\.deliveryId)
  }

  private var about: String? {
    let children = talk.children.map(\.name).formatted(.list(type: .and).locale(.appLanguage))
    let facts = [talk.children.isEmpty ? nil : children, talk.className].compactMap(\.self)
    return facts.isEmpty ? nil : facts.joined(separator: ", ")
  }
}

/// A question of the school's in full, inside its talk.
private struct AskedInTalk: View {
  @Environment(SchoolRouter.self) private var router

  let deliveryID: String
  let messages: FamilyMessages
  @State private var flow: AnswerFlow

  init(deliveryID: String, messages: FamilyMessages) {
    self.deliveryID = deliveryID
    self.messages = messages
    _flow = State(initialValue: AnswerFlow(messages.answering(deliveryID)))
  }

  var body: some View {
    let read = messages.message(deliveryID)

    Group {
      switch read.state {
      case .loaded(let message):
        QuestionView(message: message, messages: messages, flow: flow) {
          router.open(ReportPage(childID: $0))
        }
      case .failed: DidNotLoad(resource: read)
      case .empty, .idle, .loading:
        ProgressView().frame(maxWidth: .infinity, minHeight: 160)
      }
    }
    .loads(read, refreshable: false)
    .onVisitEnd { flow.leave() }
  }
}

private struct SaidView: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let said: SaidMessage
  let talkTitle: String
  let timeZone: String

  @State private var isOriginal = false

  var body: some View {
    let shown = isOriginal ? said.original : nil
    let words = shown?.words ?? (said.words.isEmpty ? said.title : said.words)
    let picked = said.choices.first { $0.key == said.answer?.value1.choice }?.label

    VStack(alignment: said.isMine ? .trailing : .leading, spacing: 6) {
      if !words.isEmpty {
        SaidBubble(words: words, language: shown?.language ?? said.language, isMine: said.isMine)
      }

      if said.hasVoice {
        SaidAloudButton { [talks = dependencies.talks, id = said.deliveryId] in
          await talks.voice(id)
        }
      }

      if let picked {
        SaidBubble(words: picked, language: said.language, isMine: !said.isMine)
          .frame(maxWidth: .infinity, alignment: said.isMine ? .leading : .trailing)
      } else if let answer = said.answer?.value1, answer.hasFile {
        TheirFile(
          deliveryID: said.deliveryId, name: talkTitle, mayOpen: answer.mayOpenFile,
          isMine: !said.isMine
        )
        .frame(maxWidth: .infinity, alignment: said.isMine ? .leading : .trailing)
      }

      FlowLayout(spacing: 12, rowAlignment: said.isMine ? .trailing : .leading, rowSpacing: 4) {
        if let original = said.original { translation(original) }

        Text(verbatim: SchoolDay.moment(said.at, in: timeZone))

        if said.isMine { Reached(said: said) }
      }
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
    }
    .frame(maxWidth: .infinity, alignment: said.isMine ? .trailing : .leading)
  }

  private func translation(_ original: SaidMessage.OriginalPayload) -> some View {
    Button {
      isOriginal.toggle()
    } label: {
      Label {
        Text(
          verbatim: Locale.appLanguage.languageTitle(isOriginal ? said.language : original.language)
        )
      } icon: {
        TranslateMark()
      }
    }
    .buttonStyle(.ghost.onEdge(said.isMine ? nil : .leading))
    .buttonTone(.quiet)
    .controlSize(.small)
    .accessibilityAddTraits(isOriginal ? .isSelected : [])
  }
}

private struct SaidBubble: View {
  let words: String
  let language: String
  let isMine: Bool

  var body: some View {
    ShareRow(share: 0.85, edge: isMine ? .trailing : .leading) {
      Text(verbatim: words)
        .typeStyle(.reading)
        .multilineTextAlignment(.leading)
        .textSelection(.enabled)
        .wordedIn(language)
        .saidBubble(isMine: isMine)
    }
  }
}

/// A paper a family sent back. Whoever may not open it sees that it came.
private struct TheirFile: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var opening = VisitRequest<Bool>()
  @State private var opened: URL?

  let deliveryID: String
  let name: String
  let mayOpen: Bool
  let isMine: Bool

  var body: some View {
    if mayOpen {
      VStack(alignment: isMine ? .trailing : .leading, spacing: 4) {
        Button(action: open) { label }
          .buttonStyle(.plain)
          .disabled(opening.isRunning)

        if opening.outcome == false {
          FailureLine(
            message: LocalizedStringResource(
              "That file couldn’t be opened", table: "Messages"))
        }
      }
      .quickLookPreview($opened)
      // The copy it's shown from goes as soon as it's closed.
      .onChange(of: opened) { shown, _ in
        if let shown { dependencies.schoolFiles.forget(shown) }
      }
      .onVisitEnd { opening.leave() }
    } else {
      label
    }
  }

  private var label: some View {
    Label {
      Text("Their file", tableName: "Messages", comment: "A paper a family sent back.")
    } icon: {
      ZStack {
        Image(systemName: "paperclip").opacity(opening.isRunning ? 0 : 1)
        if opening.isRunning { ProgressView().tint(isMine ? Color(.primaryForeground) : nil) }
      }
    }
    .typeStyle(.reading)
    .saidBubble(isMine: isMine)
  }

  private func open() {
    let files = dependencies.schoolFiles
    opening.run {
      opened = await files.document("message-files/\(deliveryID)/file", named: name)
      return opened != nil
    }
  }
}

extension View {
  fileprivate func saidBubble(isMine: Bool) -> some View {
    foregroundStyle(isMine ? Color(.primaryForeground) : Color(.foreground))
      .padding(.horizontal, 14)
      .padding(.vertical, 10)
      .background(
        isMine ? Color(.primary) : .muted,
        in: UnevenRoundedRectangle(
          topLeadingRadius: 16, bottomLeadingRadius: isMine ? 16 : 4,
          bottomTrailingRadius: isMine ? 4 : 16, topTrailingRadius: 16))
  }
}

/// How far something this person sent got.
private struct Reached: View {
  let said: SaidMessage

  var body: some View {
    switch said.state {
    case .unreached, .stopped:
      label("exclamationmark.triangle", .warningText) {
        Text(
          "Didn’t arrive", tableName: "Messages",
          comment: "A message to a family reached nobody.")
      }
      .foregroundStyle(.warningText)
    case .sent where said.isOpened:
      label("checkmark", .success) {
        Text("Read", tableName: "Messages", comment: "A family opened a message.")
      }
    case .sent:
      Text("Sent", tableName: "Messages", comment: "A message to a family arrived.")
    case .sending, .waiting, .unrecognized:
      Image(systemName: "clock")
        .accessibilityLabel(Text("On its way", tableName: "Messages"))
    }
  }

  private func label(_ symbol: String, _ color: Color, _ words: () -> Text) -> some View {
    HStack(spacing: 4) {
      Image(systemName: symbol).foregroundStyle(color).accessibilityHidden(true)
      words()
    }
  }
}

private struct WriteBar: View {
  @Environment(SchoolDependencies.self) private var dependencies

  @Bindable var writing: TalkWriting
  let deliveryID: String
  let name: String

  @State private var isFocused = false

  var body: some View {
    let first = name.split(separator: " ").first.map(String.init) ?? name
    let label = Text("Write to \(first)", tableName: "Messages")

    VStack(alignment: .leading, spacing: 8) {
      if let problem = writing.problem {
        FailureLine(
          message: problem.reason == "nobodyToTell"
            ? LocalizedStringResource(
              "Nobody in this family gets messages now. The office can change that.",
              table: "Messages")
            : LocalizedStringResource("That didn’t get through. Try again.", table: "Messages"))
      }

      HStack(alignment: .bottom, spacing: 8) {
        MultilineTextField(
          text: $writing.words, limit: TalkWriting.mostWords, lines: 1...6, prompt: label,
          label: label, isFocused: $isFocused
        )
        .typeStyle(.reading)
        .fieldBorder(isFocused: isFocused)

        BusyButton(isBusy: writing.isSending, icon: .send) {
          writing.send { [talks = dependencies.talks] in
            await talks.write($0, in: deliveryID, key: $1)
          }
        } label: {
          Text("Send", tableName: "Messages")
        }
        .labelStyle(.iconOnly)
        .buttonStyle(.mainAction.icon)
        .controlSize(.large)
        .disabled(!writing.canSend && !writing.isSending)
      }
    }
    .listRowEdges()
    .pageColumnFrame()
    .padding(.vertical, 10)
    .barBackdrop()
  }
}

/// Nobody else reads a talk in the app, and the school may still have to answer for it one day.
struct KeptNote: View {
  var body: some View {
    Text(
      "The school keeps these messages.", tableName: "Messages",
      comment: "Under where a family and a teacher write to each other."
    )
    .typeStyle(.note)
    .foregroundStyle(.mutedForeground)
    .fixedSize(horizontal: false, vertical: true)
  }
}
