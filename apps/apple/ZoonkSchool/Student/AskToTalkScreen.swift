import SwiftUI
import ZoonkSchoolsAPI

/// Where a student asks for a person, from the raised hand on everything they see. It opens over what
/// they're doing, which waits.
struct AskToTalkPage: SchoolPage {
  var isTask: Bool { true }
  var failureScreen: FailureScreen { .talk }
  var screen: some View { AskToTalkScreen() }
}

private typealias Helper = OwnTalk.HelpersPayloadPayload
private typealias HelpLine = OwnTalk.LinesPayloadPayload

extension Helper {
  fileprivate var face: FacePerson { FacePerson(id: personId, initials: initials) }
  fileprivate var said: [String] { [shortName, place].compactMap(\.self) }
  fileprivate var ask: String {
    String(
      localized: "Ask \(shortName) to come", table: "Study",
      comment: "[button] A student asks an adult at school to come and talk. %@ is the adult.")
  }
}

extension HelpLine {
  fileprivate var words: String {
    allDay
      ? String(
        localized: "\(name), any time, free", table: "Study",
        comment: "Under a country's free help line, by what it's called.")
      : String(
        localized: "\(name), free", table: "Study",
        comment: "Under a country's free help line, by what it's called.")
  }

  /// In the phone's own dialer, where the student still presses Call.
  fileprivate var url: URL? { URL(string: "tel:\(phone.filter { !$0.isWhitespace })") }
}

/// Whom, then one button. Nothing asks why, nothing makes a sound by itself, and nothing on it says
/// anything to whoever sits beside them.
private struct AskToTalkScreen: View {
  private static let lookAgain = Duration.seconds(20)

  @Environment(\.dismiss) private var dismiss
  @Environment(\.scenePhase) private var scenePhase
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var asking = OneChange()
  @State private var pickedID: String?
  /// At night they'd rather ask somebody at school than call.
  @State private var looksForSchool = false

  private var talk: Resource<OwnTalk> { dependencies.student.talk }
  private var asked: OwnTalk.AskedPayload? {
    talk.value?.asked.flatMap { $0.comingId != nil || !$0.knownIds.isEmpty ? $0 : nil }
  }

  var body: some View {
    NavigationStack {
      Group {
        switch talk.state {
        case .loaded(let shown): content(shown)
        case .failed(let error): PageNotRead(error: error) { await talk.refresh() }
        case .idle, .loading, .empty: PageLoading()
        }
      }
      .background(Color(.background).ignoresSafeArea())
      .barName(Text(verbatim: PickHelper.question))
      .toolbar(removing: .title)
      .taskClose {
        Button(action: close) {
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
    }
    .loads(talk, refreshable: false)
    .onVisitEnd { asking.leave() }
    .task { await dependencies.student.openTalk() }
    // While someone is on their way, the page says who, without the student doing anything.
    .task(id: asked != nil && scenePhase == .active) {
      guard asked != nil, scenePhase == .active else { return }
      while (try? await Task.sleep(for: Self.lookAgain)) != nil { await talk.refresh() }
    }
  }

  @ViewBuilder private func content(_ shown: OwnTalk) -> some View {
    let helpers = shown.helpers
    let one =
      helpers.first { $0.personId == pickedID } ?? (helpers.count == 1 ? helpers.first : nil)

    if let asked {
      Asked(helpers: helpers, asked: asked, lines: shown.lines)
    } else if let line = shown.lines.first,
      helpers.isEmpty || (!shown.isAnybodyThere && !looksForSchool)
    {
      CallFirst(line: line, askSchool: helpers.isEmpty ? nil : { looksForSchool = true })
    } else if let one {
      OneHelper(helper: one)
        .bottomBar(note: asking.problem == nil ? nil : BarNote(NotSavedLine.words)) {
          AskButton(helper: one, isBusy: asking.running != nil) { ask(one) }
        }
    } else {
      PickHelper(helpers: helpers) { pickedID = $0.personId }
    }
  }

  /// Back to the others first, where there's somebody else to ask.
  private func close() {
    if asked == nil, pickedID != nil { pickedID = nil } else { dismiss() }
  }

  private func ask(_ helper: Helper) {
    let student = dependencies.student
    let id = helper.personId

    asking.run("ask", id) { key in
      let asked = await student.askForPerson(id, key: key)
      if case .done(.done) = asked { await student.talk.refresh() }
      return asked
    }
  }
}

// MARK: - Whom

/// The adults the school named, for a child who may read none of their names.
private struct PickHelper: View {
  static var question: String {
    String(
      localized: "Who do you want to talk to?", table: "Study",
      comment:
        "Asks a student which of two adults at school should come. Their faces are under it.")
  }

  let helpers: [Helper]
  let pick: (Helper) -> Void

  var body: some View {
    QuestionPage(Self.question, art: .kind(.askAdult)) {
      LazyVGrid(columns: [GridItem(.adaptive(minimum: 260), spacing: 16)], spacing: 16) {
        ForEach(helpers, id: \.personId) { helper in
          Button {
            pick(helper)
          } label: {
            VStack(spacing: 16) {
              PersonFace(person: helper.face, size: 128)
              Names(helper: helper)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 32)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(
              Color.muted.opacity(0.7), in: .rect(cornerRadius: Radius.xxl, style: .continuous))
          }
          .buttonStyle(.press)
          .overlay(alignment: .topTrailing) { Hear(words: helper.said).padding(16) }
        }
      }
    }
  }
}

private struct Names: View {
  let helper: Helper
  var style = TypeStyle.section

  var body: some View {
    VStack(spacing: 2) {
      Text(verbatim: helper.shortName).typeStyle(style)
      if let place = helper.place {
        Text(verbatim: place).typeStyle(.reading).foregroundStyle(.mutedForeground)
      }
    }
    .multilineTextAlignment(.center)
    .fixedSize(horizontal: false, vertical: true)
  }
}

private struct Hear: View {
  let words: [String]

  var body: some View {
    ReadAloudButton(language: Locale.appLanguage.identifier, lines: words)
  }
}

private struct OneHelper: View {
  let helper: Helper

  var body: some View {
    MiddleColumn {
      PersonFace(person: helper.face, size: 208)
      Names(helper: helper, style: .heroTitle)
      // What the button under them does, for whoever doesn't read it.
      Hear(words: [helper.ask, helper.place].compactMap(\.self))
    }
  }
}

/// One large button, which carries the hand for whoever doesn't read it.
private struct AskButton: View {
  @Environment(SchoolSessions.self) private var sessions

  let helper: Helper
  let isBusy: Bool
  let ask: () -> Void

  var body: some View {
    let words = Text(verbatim: helper.ask)

    if sessions.current?.who.isGrownUp == true {
      BusyButton(isBusy: isBusy, action: ask) { words }.buttonStyle(.mainAction)
    } else {
      Button(action: ask) {
        HStack(spacing: 16) {
          StickerImage(name: PictureKind.askAdult.sticker)
            .frame(width: 44, height: 44)
            .frame(width: 64, height: 64)
            .background(Color(.background), in: .circle)
          words
            .typeStyle(.section)
            .foregroundStyle(Color(.background))
            .multilineTextAlignment(.leading)
        }
        .coveredBySpinner(isBusy)
        .padding(16)
        .frame(maxWidth: .infinity, minHeight: 96)
        .background(
          Color(.foreground), in: .rect(cornerRadius: Radius.xxl, style: .continuous))
      }
      .buttonStyle(.press)
      .disabled(isBusy)
    }
  }
}

// MARK: - Once asked

/// Who knows, and who's on their way. Once the school's minutes ran out, something to do besides
/// waiting.
private struct Asked: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  let helpers: [Helper]
  let asked: OwnTalk.AskedPayload
  let lines: [HelpLine]

  var body: some View {
    let known = helpers.filter { asked.knownIds.contains($0.personId) }
    let coming = helpers.first { $0.personId == asked.comingId }

    if let one = coming ?? (known.count == 1 ? known.first : nil) {
      onTheWay(one, isComing: coming != nil)
    } else {
      nobodyYet(known)
    }
  }

  private func onTheWay(_ helper: Helper, isComing: Bool) -> some View {
    let words =
      isComing
      ? String(
        localized: "\(helper.shortName) is coming", table: "Study",
        comment: "To a student who asked for a person. The name is an adult's at school.")
      : String(
        localized: "\(helper.shortName) knows", table: "Study",
        comment: "To a student who asked for a person: the one adult at school who knows now.")

    return MiddleColumn {
      HStack(spacing: 16) {
        PersonFace(person: helper.face, size: 128, isDone: true)
        Meter(value: isComing ? 1 : 0.45)
          .frame(minWidth: 40, maxWidth: 128)
          .animation(reduceMotion ? nil : .easeOut(duration: 0.7), value: isComing)
        OwnFigure(height: 104)
      }
      .accessibilityHidden(true)

      Text(verbatim: words)
        .typeStyle(.heroTitle)
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityAddTraits(.isHeader)
      Hear(words: [words])
    }
    .announcesStatus(words)
  }

  private func nobodyYet(_ known: [Helper]) -> some View {
    let near = String(
      localized: "Tell a grown-up near you", table: "Study",
      comment:
        "To a student who asked for an adult some minutes ago, when nobody has answered yet.")

    return MiddleColumn {
      FlowLayout(spacing: 24, alignment: .top, rowSpacing: 16) {
        ForEach(known, id: \.personId) { helper in
          VStack(spacing: 12) {
            PersonFace(person: helper.face, size: 112, isDone: true)
            Text(verbatim: helper.shortName).typeStyle(.rowTitle)
          }
        }
      }

      VStack(spacing: 12) {
        OtherWay(kind: .askAdult, title: near, ground: Color.warning.opacity(0.15))
        ForEach(lines, id: \.phone) {
          OtherWay(kind: .call, title: $0.phone, line: $0.words, url: $0.url)
        }
      }
      .padding(.top, 12)
    }
  }
}

/// The student, as their buddy or, without one, their own face.
private struct OwnFigure: View {
  @Environment(SchoolSessions.self) private var sessions

  let height: CGFloat

  var body: some View {
    if let buddy = sessions.current?.who.buddy {
      OwnBuddy(buddy: buddy, height: height)
    } else {
      PersonFace(
        person: FacePerson(
          id: sessions.here.school?.personID ?? "", name: sessions.current?.who.name ?? ""),
        size: height)
    }
  }
}

/// Something else they can do now: a picture, a few words, and the words aloud.
private struct OtherWay: View {
  @Environment(\.openURL) private var openURL

  let kind: PictureKind
  let title: String
  var line: String?
  var ground = Color.muted.opacity(0.7)
  var url: URL?

  var body: some View {
    HStack(spacing: 16) {
      if let url {
        Button {
          openURL(url)
        } label: {
          words
        }
        .buttonStyle(.press)
      } else {
        words
      }
      Hear(words: [title, line].compactMap(\.self))
    }
    .padding(16)
    .background(ground, in: .rect(cornerRadius: Radius.xl, style: .continuous))
  }

  private var words: some View {
    HStack(spacing: 16) {
      StickerImage(name: kind.sticker).frame(width: 56, height: 56)
      VStack(alignment: .leading, spacing: 2) {
        Text(verbatim: title).typeStyle(.section)
        if let line {
          Text(verbatim: line).typeStyle(.note).foregroundStyle(.mutedForeground)
        }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .contentShape(.rect)
  }
}

/// At night and on a day without classes nobody could come, so the free line that answers now is
/// first, and whoever hears tomorrow is one press away. An iPad that can't call shows the number all
/// the same.
private struct CallFirst: View {
  @Environment(\.openURL) private var openURL

  let line: HelpLine
  /// Nil where the school has nobody to ask.
  let askSchool: (() -> Void)?

  var body: some View {
    MiddleColumn {
      StickerImage(name: PictureKind.call.sticker).frame(width: 144, height: 144)
      VStack(spacing: 8) {
        Text(verbatim: line.phone)
          .typeStyle(TypeStyle(size: 60, relativeTo: .largeTitle, weight: .semibold))
          .minimumScaleFactor(0.4)
          .lineLimit(1)
          .accessibilityAddTraits(.isHeader)
        Text(verbatim: line.words)
          .typeStyle(.reading)
          .foregroundStyle(.mutedForeground)
          .multilineTextAlignment(.center)
      }
      Hear(words: [line.phone, line.words])
    }
    .bottomBar {
      if let askSchool {
        Button(action: askSchool) {
          Text(
            "Ask somebody at school", tableName: "Study",
            comment:
              "[button] At night, under a country's help line: asks an adult of the school, who hears of it and comes on the next school day."
          )
        }
        .buttonStyle(.outline)
      }
      Button {
        if let url = line.url { openURL(url) }
      } label: {
        Text("Call now", tableName: "Study", comment: "[button] Calls a phone number.")
      }
      .buttonStyle(.mainAction)
    }
  }
}
