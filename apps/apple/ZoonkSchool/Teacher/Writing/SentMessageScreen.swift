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
      LocalizedStringResource(
        "Sent", table: "Teacher", comment: "[sent-message] A message to families left."),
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

/// What was said, how many said what, whom it never reached, and every family as a face.
private struct SentPage: View {
  /// Whole rows of two, three, four, six or seven.
  private static let facesAtOnce = 84

  @Environment(SchoolRouter.self) private var router

  let sent: SentMessage

  var body: some View {
    let lost = sent.families.filter(\.isLost)
    let reached = sent.families.filter { !$0.isLost }

    ZoonkList {
      Section {
        ThingHead(
          sent.title,
          art: sent.audience?.value1.className.map { .circle(ClassCircle(name: $0, isNamed: true)) }
        )
        VStack(alignment: .leading, spacing: 16) {
          Text(verbatim: sent.words).typeStyle(.verdictAnswer.weight(.medium))
          if sent.languages.count > 1 {
            LanguagesFact(languages: sent.languages).typeStyle(.body)
          }
        }
        .listBlock()
      }

      Section { counts(reached).listBlock() }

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
              "\(Text(Image(systemName: "exclamationmark.triangle")).foregroundStyle(Color(.warning))) \(anotherWay(lost.count + sent.withoutAdult.count))"
            ))
        }
      }

      if !reached.isEmpty {
        // Whoever hasn't answered first, then whoever hasn't opened it.
        let faces = reached.enumerated()
          .sorted { ($0.element.order, $0.offset) < ($1.element.order, $1.offset) }
          .map { face($0.element) }

        Section {
          // A whole school's is made as it's scrolled to.
          ForEach(Array(stride(from: 0, to: faces.count, by: Self.facesAtOnce)), id: \.self) {
            FaceWall(people: Array(faces.dropFirst($0).prefix(Self.facesAtOnce)))
              .listRowSeparator(.hidden)
              .listBlock()
          }
        }

        let papers = reached.filter { $0.answer?.value1.papers.isEmpty == false }
        if !papers.isEmpty {
          Section {
            ForEach(papers, id: \.deliveryId) { family in
              ListRow(family.children.asList, valuePart: .declared) {
                EmptyView()
              } trailing: {
                TheirFiles(
                  deliveryID: family.deliveryId, papers: family.answer?.value1.papers ?? [])
              }
            }
          }
        }
      }
    }
  }

  private func anotherWay(_ count: Int) -> Text {
    Text(
      "Tell them another way (\(count))", tableName: "Teacher",
      comment: "Families a message couldn't get to, so the school calls or writes on paper.")
  }

  /// A check once they answered or read it, and what they said under the name.
  private func face(_ family: SentMessage.FamiliesPayloadPayload) -> FaceWall.Person {
    let student = family.students.first
    let name = family.children.asList
    let picked = sent.choices.first { $0.key == family.answer?.value1.choice }?.label
    let wrote = String(
      localized: "Wrote back", table: "Teacher",
      comment: "Under a family that answered a teacher's message with words.")

    return FaceWall.Person(
      id: student?.id ?? family.deliveryId,
      name: ShownName(
        full: name, initials: FacePerson.initials(of: student?.name ?? name), kept: name,
        short: name), isDone: family.answer != nil || family.isOpened,
      detail: picked ?? (family.hasWritten ? wrote : nil),
      open: family.hasWritten
        ? { router.open(TalkPage(deliveryID: family.deliveryId)) } : nil)
  }

  /// How many gave each answer, or read what asks for nothing, as large as the answer is small.
  private func counts(_ reached: [SentMessage.FamiliesPayloadPayload]) -> some View {
    func tally(_ key: String) -> Int {
      sent.families.count { $0.answer?.value1.choice == key }
    }

    let notYet = Text(
      "Not yet", tableName: "Teacher",
      comment: "[not-answered] How many families haven't answered a message.")
    let asked =
      sent.choices.map { (label: Text(verbatim: $0.label), count: tally($0.key)) }
      + (sent.kind == "file"
        ? [(label: Text("Sent a file", tableName: "Teacher"), count: tally("file"))] : [])
    let read = reached.count(where: \.isOpened)
    let all =
      asked.isEmpty
      ? [
        (
          label: Text(
            "Read", tableName: "Teacher", comment: "[message-read] A family opened a message."),
          count: read
        ), (label: notYet, count: reached.count - read),
      ] : asked + [(label: notYet, count: reached.count - asked.reduce(0) { $0 + $1.count })]

    return FlowLayout(spacing: 32, alignment: .top, rowSpacing: 16) {
      ForEach(all.indices, id: \.self) { index in
        VStack(alignment: .leading, spacing: 2) {
          BigQuantity(all[index].count.formatted(), style: .pageTitle)
          all[index].label.typeStyle(.body).foregroundStyle(.mutedForeground)
        }
        .frame(maxWidth: 160, alignment: .leading)
        .fixedSize()
        .accessibilityElement(children: .combine)
      }
    }
  }
}

extension SentMessage.FamiliesPayloadPayload {
  fileprivate var isLost: Bool { state == .unreached || state == .stopped }

  /// Whoever hasn't answered, then whoever hasn't opened it.
  fileprivate var order: Int { (answer == nil ? 0 : 2) + (isOpened ? 1 : 0) }
}

extension SentMessage {
  /// "All of 7B", "15 families in 7B", or everyone.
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
        localized: "\(audience.count) families in \(className)", table: "Teacher",
        comment:
          "A message went to the families of some students of one class: how many, then the class, such as 7B."
      )
  }
}
