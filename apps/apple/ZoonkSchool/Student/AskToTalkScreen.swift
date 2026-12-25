import SwiftUI
import ZoonkSchoolsAPI

/// Where a student asks for a person, from the menu of everything they see. It opens over what
/// they're doing, which waits.
struct AskToTalkPage: SchoolPage {
  static let title = LocalizedStringResource(
    "Need to talk?", table: "Study",
    comment: "Where a student asks for a person at school to talk to, with no reason asked.")

  var isTask: Bool { true }
  var failureScreen: FailureScreen { .talk }
  var screen: some View { AskToTalkScreen() }
}

/// One person, one press, no reason asked. The country's own free line is always under it.
private struct AskToTalkScreen: View {
  private static let lookAgain = Duration.seconds(20)

  @Environment(\.dismiss) private var dismiss
  @Environment(\.scenePhase) private var scenePhase
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var asking = OneChange()

  private var talk: Resource<OwnTalk> { dependencies.student.talk }
  private var isWaiting: Bool { talk.value?.asked != nil }

  var body: some View {
    NavigationStack {
      OwnPage(String(localized: AskToTalkPage.title), talk) { shown in
        if let helper = shown.helper { card(helper, asked: shown.asked) }

        if !shown.lines.isEmpty {
          Section {
            ForEach(shown.lines, id: \.phone) { HelpLine(line: $0) }
          }
        }
      }
      .taskClose {
        Button {
          dismiss()
        } label: {
          Label {
            Text(
              "Close", tableName: "Study",
              comment: "[button] Leaves a task for the page under it.")
          } icon: {
            Image(systemName: "xmark")
          }
        }
        .leavesOnEscape()
      }
      .bottomBar(note: asking.problem == nil ? nil : BarNote(NotSavedLine.words)) {
        if let helper = talk.value?.helper, !isWaiting {
          BusyButton(isBusy: asking.running != nil, action: ask) {
            Text(
              "Ask \(helper.shortName) to find me", tableName: "Study",
              comment:
                "[button] A student asks an adult at school to come and talk. The name is the adult's."
            )
          }
          .buttonStyle(.mainAction)
        }
      }
    }
    .onVisitEnd { asking.leave() }
    .task { await dependencies.student.openTalk() }
    // While someone is on their way, the page says who, without the student doing anything.
    .task(id: isWaiting && scenePhase == .active) {
      guard isWaiting, scenePhase == .active else { return }
      while (try? await Task.sleep(for: Self.lookAgain)) != nil { await talk.refresh() }
    }
  }

  private func ask() {
    let student = dependencies.student

    asking.run("ask", "ask") { key in
      let asked = await student.askForPerson(key: key)
      if case .done(.done) = asked { await student.talk.refresh() }
      return asked
    }
  }

  private func card(_ helper: OwnTalk.HelperPayload, asked: OwnTalk.AskedPayload?) -> some View {
    Section {
      VStack(spacing: 20) {
        Face(initials: helper.initials, size: 96, fill: Color(.background))

        VStack(spacing: 4) {
          Text(verbatim: helper.name)
            .typeStyle(.section)
          if let place = helper.place {
            Text(verbatim: place)
              .typeStyle(.body)
              .foregroundStyle(.mutedForeground)
          }
        }

        if let asked { Asked(asked: asked) }
      }
      .multilineTextAlignment(.center)
      .padding(.horizontal, 24)
      .padding(.vertical, 40)
      .frame(maxWidth: .infinity)
      .well()
      .accessibilityElement(children: .combine)
      .listBlock()
    }
    .announcesStatus(asked.map(Asked.words))
  }
}

private struct Asked: View {
  let asked: OwnTalk.AskedPayload

  static func words(_ asked: OwnTalk.AskedPayload) -> String {
    if let coming = asked.coming {
      return String(
        localized: "\(coming) is coming to find you", table: "Study",
        comment: "To a student who asked for a person. The name is an adult's at school.")
    }

    let names = asked.known.formatted(.list(type: .and).locale(.appLanguage))

    return asked.known.count == 1
      ? String(
        localized: "\(names) knows", table: "Study",
        comment: "To a student who asked for a person: the one adult at school who knows now.")
      : String(
        localized: "\(names) know", table: "Study",
        comment: "To a student who asked for a person: the adults at school who know now.")
  }

  var body: some View {
    HStack(spacing: 10) {
      Image(systemName: "checkmark")
        .foregroundStyle(Color(.success))
        .accessibilityHidden(true)
      Text(verbatim: Self.words(asked))
    }
    .typeStyle(.rowTitle)
  }
}

/// A country's free line, in the phone's own dialer, where the student still presses Call. An iPad
/// that can't call shows the number all the same.
private struct HelpLine: View {
  @Environment(\.openURL) private var openURL

  let line: OwnTalk.LinesPayloadPayload

  var body: some View {
    Button {
      let digits = line.phone.filter { !$0.isWhitespace }
      if let url = URL(string: "tel:\(digits)") { openURL(url) }
    } label: {
      ListRow(line.phone, description: words) {
        RowSymbol("phone")
      }
      .disclosureChevron()
      .paddedAsDividedRow()
    }
    .tint(.primary)
    .padsItselfAsDividedRow()
  }

  private var words: Text {
    line.allDay
      ? Text(
        "\(line.name), any time, free", tableName: "Study",
        comment: "Under a country's free help line, by what it's called.")
      : Text(
        "\(line.name), free", tableName: "Study",
        comment: "Under a country's free help line, by what it's called.")
  }
}
