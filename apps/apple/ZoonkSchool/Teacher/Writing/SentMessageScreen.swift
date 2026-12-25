import QuickLook
import SwiftUI
import ZoonkSchoolsAPI

/// A message that went to many, by any of its deliveries: what was said, what each family answered and
/// whom it never reached.
struct SentMessagePage: SchoolPage {
  let deliveryID: String
  /// Its teacher just sent it, and may take it back for the moment it's still here.
  var isJustSent = false

  var failureScreen: FailureScreen { .messages }
  var screen: some View { SentMessageScreen(page: self) }
}

private struct SentMessageScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let page: SentMessagePage

  var body: some View {
    let read = dependencies.teacher.writing.sent[page.deliveryID]

    Group {
      switch read.state {
      case .loaded(let sent): SentPage(sent: sent)
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(
      read.value.map(\.title) ?? String(localized: "Message", table: "Teacher")
    )
    .offersTakingBack(page.isJustSent ? page.deliveryID : nil)
    .loads(read)
  }
}

extension View {
  /// "Sent · Undo" for the moment a message is still here.
  func offersTakingBack(_ deliveryID: String?) -> some View {
    modifier(OffersTakingBack(deliveryID: deliveryID))
  }
}

private struct OffersTakingBack: ViewModifier {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss
  @State private var taking = OneChange()
  @State private var isOver = false

  let deliveryID: String?

  func body(content: Content) -> some View {
    content
      .bottomBar(note: note) {}
      .task {
        guard deliveryID != nil, (try? await Task.sleep(for: .seconds(8))) != nil else { return }
        isOver = true
      }
      .onVisitEnd {
        taking.leave()
        isOver = true
      }
  }

  private var note: BarNote? {
    guard let deliveryID else { return nil }

    if taking.problem != nil {
      return BarNote(LocalizedStringResource("It’s already on its way", table: "Teacher"))
    }

    guard !isOver || taking.running != nil else { return nil }

    return BarNote(
      LocalizedStringResource("Sent", table: "Teacher", comment: "A message to families left."),
      tone: .status,
      action: BarNote.Action(
        label: Text("Undo", tableName: "Teacher"), isBusy: taking.running != nil
      ) {
        let writing = dependencies.teacher.writing
        taking.run("back", deliveryID) { key in
          await writing.takeBack(deliveryID, key: key)
        } then: { _ in
          dismiss()
        }
      }, reports: nil)
  }
}

private struct SentPage: View {
  let sent: SentMessage

  var body: some View {
    let lost = sent.families.filter(\.isLost)
    let reached = sent.families.filter { !$0.isLost }

    ZoonkList {
      Section {
        PageHeader(sent.title).listBlock()
      }

      Section {
        VStack(alignment: .leading, spacing: 12) {
          Text(verbatim: sent.words)
            .typeStyle(.message)
            .padding(20)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(.muted, in: .rect(cornerRadius: Radius.xl))
          if sent.languages.count > 1 {
            LanguagesFact(languages: sent.languages).typeStyle(.body)
          }
        }
        .listBlock()
      }

      if !sent.choices.isEmpty || sent.kind == "file" || sent.kind == "tells" {
        Section { VStack(spacing: 16) { counts }.listBlock() }
      }

      // Whom it didn't get to comes first: somebody has to tell them another way.
      if !lost.isEmpty || !sent.withoutAdult.isEmpty {
        Section {
          ForEach(lost, id: \.deliveryId) { family in
            ListRow(family.children.asList, description: Text(verbatim: family.name))
          }
          ForEach(sent.withoutAdult, id: \.self) { child in
            ListRow(child, description: Text("No adult gets messages", tableName: "Teacher"))
          }
        } header: {
          SectionTitle(
            Text(
              "\(Image(systemName: "exclamationmark.triangle")) Tell them another way (\(lost.count + sent.withoutAdult.count))",
              tableName: "Teacher",
              comment:
                "Families a message couldn't get to, so the school calls or writes on paper. The first variable is a warning mark and the second how many."
            ))
        }
      }

      if !reached.isEmpty {
        Section {
          ForEach(reached, id: \.deliveryId) { FamilyLine(family: $0, choices: sent.choices) }
        } header: {
          SectionTitle(Text("Families", tableName: "Teacher"))
        }
      }
    }
  }

  /// Each answer and how many gave it, or how many read what asks for nothing.
  @ViewBuilder private var counts: some View {
    let families = sent.families

    ForEach(sent.choices, id: \.key) { choice in
      AnswerCount(
        label: Text(verbatim: choice.label),
        count: families.count { $0.answer?.value1.choice == choice.key }, of: families.count)
    }

    switch sent.kind {
    case "file":
      AnswerCount(
        label: Text("Sent a file", tableName: "Teacher"),
        count: families.count { $0.answer?.value1.choice == "file" }, of: families.count)
    case "tells":
      AnswerCount(
        label: Text("Read", tableName: "Teacher", comment: "A family opened a message."),
        count: families.count { !$0.isLost && $0.isOpened }, of: families.count)
    default: EmptyView()
    }
  }
}

private struct AnswerCount: View {
  let label: Text
  let count: Int
  let of: Int

  var body: some View {
    VStack(spacing: 8) {
      HStack(spacing: 16) {
        label
          .typeStyle(.rowTitle)
          .frame(maxWidth: .infinity, alignment: .leading)
        Text(count, format: .number).typeStyle(.data)
      }
      Meter(value: Double(count), total: Double(max(of, 1)), fill: Color(.foreground))
        .accessibilityHidden(true)
    }
    .accessibilityElement(children: .combine)
  }
}

/// What a family wrote opens their talk, and what they sent opens the file.
private struct FamilyLine: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var opening = VisitRequest<Bool>()
  @State private var opened: URL?

  let family: SentMessage.FamiliesPayloadPayload
  let choices: [AnswerChoice]

  private var hasFile: Bool { family.answer?.value1.hasFile == true }

  var body: some View {
    if hasFile {
      Button(action: openFile) { row }
        .tint(.primary)
        .quickLookPreview($opened)
        // The copy it's shown from goes as soon as it's closed.
        .onChange(of: opened) { shown, _ in
          if let shown { dependencies.schoolFiles.forget(shown) }
        }
        .onVisitEnd { opening.leave() }
    } else if family.hasWritten {
      Button {
        router.open(TalkPage(deliveryID: family.deliveryId))
      } label: {
        row.disclosureChevron()
      }
      .tint(.primary)
    } else {
      row
    }
  }

  private func openFile() {
    let files = dependencies.schoolFiles
    opening.run {
      opened = await files.document(
        "message-files/\(family.deliveryId)/file", named: family.children.asList)
      return opened != nil
    }
  }

  private var row: some View {
    let answer = family.answer?.value1

    return ListRow(
      family.children.asList, description: Text(verbatim: family.name), valuePart: .declared
    ) {
      Face(initials: family.initials)
    } trailing: {
      if opening.isRunning {
        ProgressView()
      } else if opening.outcome == false {
        Text("That file couldn’t be opened", tableName: "Teacher")
          .typeStyle(.note)
          .foregroundStyle(.destructiveText)
      } else if hasFile {
        Label {
          Text("Their file", tableName: "Teacher", comment: "A paper a family sent back.")
        } icon: {
          Image(systemName: "paperclip")
        }
        .typeStyle(.meta)
      } else if let picked = choices.first(where: { $0.key == answer?.choice }) {
        DayDetail(words: picked.label)
      } else if family.isOpened {
        Image(systemName: "checkmark")
          .foregroundStyle(Color(.success))
          .accessibilityLabel(
            Text("Read", tableName: "Teacher", comment: "A family opened a message."))
      }
    }
  }
}

extension SentMessage.FamiliesPayloadPayload {
  fileprivate var isLost: Bool { state == .unreached || state == .stopped }
}

extension SentMessage {
  /// "All of 7B", "15 in 7B", or everyone.
  fileprivate var title: String {
    guard let audience = audience?.value1 else {
      return String(localized: "Message", table: "Teacher")
    }

    guard let className = audience.className else {
      return String(
        localized: "Whole school", table: "Teacher",
        comment: "A message went to every family of the school.")
    }

    return audience.isAll
      ? String(
        localized: "All of \(className)", table: "Teacher",
        comment:
          "A message goes to every family of one class. The variable is the class, such as 7B.")
      : String(
        localized: "\(audience.count) in \(className)", table: "Teacher",
        comment:
          "A message went to the families of some students of one class: how many, then the class, such as 7B."
      )
  }
}
