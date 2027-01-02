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
      case .failed(.notFound), .empty: PageNotFound()
      case .failed: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .toolbarTitleDisplayMode(.inline)
    .loads(read)
  }
}

private struct TalkView: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  /// About a phone's screen of what was said.
  private static let mostSaid = 6

  let talk: SeenTalk
  let deliveryID: String
  let isJustSent: Bool
  let title: String

  @State private var writing = TalkWriting()
  /// Once somebody reads them nothing closes again under their eyes.
  @State private var first: Int

  init(talk: SeenTalk, deliveryID: String, isJustSent: Bool, title: String) {
    self.talk = talk
    self.deliveryID = deliveryID
    self.isJustSent = isJustSent
    self.title = title

    let said = talk.messages.filter { $0.id != Self.question(in: talk, deliveryID)?.id }
    let last = said.count - Self.mostSaid
    let unread = said.firstIndex { !$0.isMine && !$0.isOpened }
    _first = State(initialValue: max(0, min(last, unread ?? last)))
  }

  /// One at a time: the one that was opened. Any other waits in its place, with its own way here.
  private static func question(in talk: SeenTalk, _ deliveryID: String) -> SaidMessage? {
    talk.messages.first {
      $0.deliveryId == deliveryID && !$0.isMine && AskedMessage.asks($0.kind)
    }
  }

  /// What this family didn't answer yet, in every talk.
  private var waiting: [FamilyQuestion] {
    talk.isFamily ? dependencies.today.family.value?.questions ?? [] : []
  }

  /// How many stay behind one press. One alone is shown, since it fits where "1 earlier" would be.
  private func earlier(in said: [SaidMessage], _ waiting: [FamilyQuestion]) -> Int {
    let asked = said.firstIndex { one in waiting.contains { $0.deliveryId == one.deliveryId } }
    let hidden = min(first, asked ?? first)
    return hidden > 1 ? hidden : 0
  }

  var body: some View {
    let question = Self.question(in: talk, deliveryID)
    let said = talk.messages.filter { $0.id != question?.id }
    let waiting = waiting
    let earlier = earlier(in: said, waiting)
    let schools = sessions.current?.who.schools ?? []
    // A question has its own place to write, under its answers.
    let canWrite = talk.canWrite && question.map { !AskedMessage.hasOwnField($0.kind) } ?? true

    ScrollViewReader { scroll in
      ZoonkList {
        Section {
          TitleBlock {
            ThingHead(
              talk.other.map { other in
                // Whoever works at the school is no relation, and the line under the name says which
                // child.
                other.relation == nil
                  ? other.name
                  : talkName(
                    other.name, relation: other.relation,
                    of: talk.children.first?.name.split(separator: " ").first.map(String.init))
              } ?? title,
              art: talk.other.map { .faces([FacePerson(id: $0.id, initials: $0.initials)]) })
          } about: {
            About(
              talk: talk,
              school: schools.count > 1 ? schools.first { $0.id == talk.schoolId } : nil)
          }
          .listRowSeparator(.hidden)

          if let question {
            AskedInTalk(
              deliveryID: question.deliveryId, messages: dependencies.familyMessages,
              // What else they asked, once this one is answered.
              nextID: waiting.first { one in said.contains { $0.deliveryId == one.deliveryId } }?
                .deliveryId
            )
            .id(question.deliveryId)
            .followsBlock()
            .listBlock()
          }
        }

        if !said.isEmpty {
          Section {
            if earlier > 0 {
              Button {
                first = 0
              } label: {
                Text(
                  "\(earlier) earlier", tableName: "Messages",
                  comment:
                    "[button] Over the last messages of a conversation: shows the ones before them."
                )
              }
              .buttonStyle(.ghost.onEdge(.leading))
              .buttonTone(.quiet)
              .listRowSeparator(.hidden)
            }
            ForEach(said.dropFirst(earlier), id: \.id) { one in
              SaidView(
                said: one, question: waiting.first { $0.deliveryId == one.deliveryId },
                timeZone: talk.timeZone
              )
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
    .bottomSafeAreaBar(holdsField: true) {
      if canWrite { WriteBar(writing: writing, deliveryID: deliveryID, name: title) }
    }
    .task(id: unread) {
      if !unread.isEmpty { await dependencies.talks.read(unread, in: talk) }
    }
    .task {
      if talk.isFamily { await dependencies.today.family.load() }
    }
    .onVisitEnd { writing.leave() }
  }

  private var unread: [String] {
    talk.messages.filter { !$0.isMine && !$0.isOpened }.map(\.deliveryId)
  }
}

/// Which child it's about, a press from their page, and which school.
private struct About: View {
  @Environment(SchoolRouter.self) private var router

  let talk: SeenTalk
  let school: SchoolHere?

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      ForEach(talk.children, id: \.id) { child in
        Button {
          if talk.isFamily {
            router.open(ChildPage(childID: child.id))
          } else {
            router.open(StudentPage(personID: child.id, name: child.name))
          }
        } label: {
          HStack(spacing: 4) {
            Text(verbatim: [child.name, talk.className].compactMap(\.self).joinedFacts())
            Image(systemName: "chevron.forward").imageScale(.small)
          }
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .contentShape(MinimumHitArea())
        }
        .buttonStyle(.plain)
      }
      // For whoever has more than one.
      if let school { SchoolLine(school: school) }
    }
  }
}

/// A question of the school's in full, inside its talk.
private struct AskedInTalk: View {
  @Environment(SchoolRouter.self) private var router

  let deliveryID: String
  let messages: FamilyMessages
  let nextID: String?
  @State private var flow: AnswerFlow

  init(deliveryID: String, messages: FamilyMessages, nextID: String?) {
    self.deliveryID = deliveryID
    self.messages = messages
    self.nextID = nextID
    _flow = State(initialValue: AnswerFlow(messages.answering(deliveryID)))
  }

  var body: some View {
    let read = messages.message(deliveryID)

    Group {
      switch read.state {
      case .loaded(let message):
        QuestionView(
          message: message, messages: messages, flow: flow, isUnderName: true,
          next: nextID.map { id in { router.open(TalkPage(deliveryID: id)) } }
        ) {
          router.open(ReportPage(childID: $0))
        }
      case .failed: PartNotRead(read: read)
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
  @Environment(SchoolRouter.self) private var router

  let said: SaidMessage
  /// While it waits for this family's answer, in their language.
  let question: FamilyQuestion?
  let timeZone: String

  @State private var isOriginal = false

  var body: some View {
    let shown = isOriginal ? said.original : nil
    let words = shown?.words ?? (said.words.isEmpty ? said.title : said.words)
    let picked = said.choices.first { $0.key == said.answer?.value1.choice }?.label

    VStack(spacing: 12) {
      side(isMine: said.isMine) {
        if !words.isEmpty {
          SaidBubble(words: words, language: shown?.language ?? said.language, isMine: said.isMine)
        }

        if said.hasVoice {
          SaidAloudButton { [talks = dependencies.talks, id = said.deliveryId] in
            await talks.voice(id)
          }
        }

        FlowLayout(spacing: 12, rowAlignment: said.isMine ? .trailing : .leading, rowSpacing: 4) {
          if let original = said.original { translation(original) }
          moment(said.at)
          if said.isMine { Reached(said: said) }
        }
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)
      }

      // What came back is on the other side of what was asked.
      if let answer = said.answer?.value1, picked != nil || !answer.papers.isEmpty {
        side(isMine: !said.isMine) {
          if let picked {
            SaidBubble(
              words: picked, language: said.language, isMine: !said.isMine, isPressed: true)
          }

          if !answer.papers.isEmpty {
            TheirFiles(
              deliveryID: said.deliveryId, papers: answer.papers, mayOpen: answer.mayOpenPapers,
              isMine: !said.isMine)
          }

          if let answeredAt = said.answeredAt {
            moment(answeredAt)
              .typeStyle(.meta)
              .foregroundStyle(.mutedForeground)
          }
        }
      }

      if let question {
        Button {
          router.open(TalkPage(deliveryID: question.deliveryId))
        } label: {
          Text(verbatim: question.answer).wordedIn(question.language)
        }
        .buttonStyle(.outline)
        .controlSize(.large)
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
  }

  private func side(isMine: Bool, @ViewBuilder _ content: () -> some View) -> some View {
    VStack(alignment: isMine ? .trailing : .leading, spacing: 6, content: content)
      .frame(maxWidth: .infinity, alignment: isMine ? .trailing : .leading)
  }

  private func moment(_ time: Date) -> Text {
    Text(verbatim: SchoolDay.moment(time, in: timeZone))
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
  /// An answer somebody pressed, and not words they typed.
  var isPressed = false

  var body: some View {
    ShareRow(share: 0.85, edge: isMine ? .trailing : .leading) {
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        if isPressed {
          Image(systemName: "checkmark").imageScale(.small).accessibilityHidden(true)
        }
        Text(verbatim: words)
          .multilineTextAlignment(.leading)
          .textSelection(.enabled)
          // VoiceOver's own word for it, where the check is for the eye.
          .accessibilityAddTraits(isPressed ? .isSelected : [])
      }
      .typeStyle(.reading)
      .wordedIn(language)
      .saidBubble(isMine: isMine)
    }
  }
}

extension View {
  func saidBubble(isMine: Bool) -> some View {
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
        Text("Read", tableName: "Messages", comment: "[message-read] A family opened a message.")
      }
    case .sent:
      Text("Sent", tableName: "Messages", comment: "[sent-message] A message to a family arrived.")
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
