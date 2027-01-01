import SwiftUI
import ZoonkSchoolsAPI

/// What a family keeps about itself for one child. A new phone counts once it's proved, and a new
/// person once the office says yes.
struct DetailsPage: SchoolPage {
  static let title = LocalizedStringResource(
    "Your details", table: "Family",
    comment:
      "A family's page with who may pick their child up, what the school knows, and how it reaches them."
  )

  let childID: String

  var failureScreen: FailureScreen { .children }
  var screen: some View { WithChild(id: childID) { DetailsScreen(child: $0) } }
}

private struct DetailsScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  let child: FamilyChild

  /// One for each part of the page, which says under itself what didn't save.
  @State private var reaching = OneChange()
  @State private var pickingUp = OneChange()
  @State private var knowing = OneChange()
  @State private var choosing = OneChange()

  var body: some View {
    let details = dependencies.family.details(child.id)
    let title = DetailsPage.title

    Group {
      switch details.state {
      case .loaded(let known):
        ZoonkList {
          Section {
            TitleBlock {
              PageHeader(title)
            } about: {
              SchoolLine(
                school: sessions.current?.who.schools.first { $0.id == child.schoolId })
            }
          }

          WhoPicksUp(family: known.family, childID: child.id, change: pickingUp)
          WhatWeKnow(family: known.family, childID: child.id, change: knowing)
          HowWeReachYou(family: known.family, childID: child.id, change: reaching)
          AIChoiceRow(choice: known.ai, child: child, change: choosing)
        }
      case .failed: PageNotRead(details)
      case .empty, .idle, .loading: PageLoading()
      }
    }
    .loads(details)
    .barTitleAfterHero(String(localized: title))
    .onVisitEnd {
      reaching.leave()
      pickingUp.leave()
      knowing.leave()
      choosing.leave()
    }
  }
}

extension ChangeProblem {
  fileprivate var familyWords: LocalizedStringResource {
    switch reason {
    case "lastOne":
      LocalizedStringResource("Add another way to reach you first.", table: "Family")
    case "tellingThem": .tellingThem
    case "tooMany": .officeStillAnswers
    default: .notSaved
    }
  }
}

extension LocalizedStringResource {
  static var tellingThem: LocalizedStringResource {
    LocalizedStringResource(
      "Try again in a minute. We’re telling this one about the new one first.", table: "Family")
  }

  static var officeStillAnswers: LocalizedStringResource {
    LocalizedStringResource(
      "The office still has to answer what you asked before.", table: "Family")
  }
}

private struct NotSaved: View {
  let problem: ChangeProblem?

  var body: some View {
    if let problem { FailureLine(message: problem.familyWords) }
  }
}

/// A row's quiet button, as quiet as the row's own mark.
private struct RowAction: View {
  let symbol: String
  let label: Text
  let isBusy: Bool
  let act: () -> Void

  var body: some View {
    BusyButton(isBusy: isBusy, action: act) {
      Image(systemName: symbol)
    }
    .buttonStyle(.ghost.icon.onEdge(.trailing))
    .buttonTone(.quiet)
    .controlSize(.large)
    .accessibilityLabel(label)
  }
}

/// A row that opens a sheet to add something.
private struct AddRow: View {
  let title: LocalizedStringResource
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      ListRow(title) { RowSymbol("plus") }
        .contentShape(.rect)
    }
    .tint(.primary)
  }
}

/// What they asked the office, with the way to take it back.
private struct WaitingRow: View {
  let title: Text
  var fact: String?
  let isBusy: Bool
  let undo: () -> Void

  var body: some View {
    HStack(spacing: 8) {
      ListRow(
        title,
        descriptionFacts: [fact, String(localized: "Waiting for the office", table: "Family")]
          .compactMap(\.self)
      ) {
        RowSymbol("circle.dashed")
      }

      BusyButton(isBusy: isBusy, action: undo) { Text("Undo", tableName: "Family") }
        .buttonStyle(.ghost.onEdge(.trailing))
        .controlSize(.small)
    }
  }
}

/// Where the school writes to this person, and in which language.
private struct HowWeReachYou: View {
  /// Each by its own name, so nobody looks for "Arabic" in a language they don't read.
  private static let languages = FamilyLanguage.allCases
    .map { (language: $0, name: ownName($0.rawValue)) }
    .sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let family: SeenFamily
  let childID: String
  let change: OneChange

  var body: some View {
    Section {
      ForEach(family.contacts, id: \.id) { contact in
        HStack(spacing: 8) {
          ListRow(
            Text(verbatim: contact.shown).strikethrough(contact.isOff),
            description: contact.isOff
              ? Text("Messages don’t arrive here", tableName: "Family") : nil
          ) {
            RowSymbol(symbol(of: contact.channel))
          }

          RowAction(
            symbol: "trash", label: Text("Remove \(contact.shown)", tableName: "Family"),
            isBusy: change.running == contact.id
          ) {
            change.run(contact.id, contact.id) {
              await dependencies.family.removeContact(contact.id, of: childID, key: $0)
            }
          }
        }
        // Its button is as tall as a row already.
        .rowInsets(.all, 0)
      }

      AddRow(title: LocalizedStringResource("Add an email or phone", table: "Family")) {
        router.show(sheet: AddContactPage(childID: childID))
      }

      SettingPicker(
        title: Text(
          "Language", tableName: "Family",
          comment:
            "[language-label] Names the choice of the language a school writes to a family in."),
        systemImage: "translate",
        selection: Binding {
          family.language
        } set: { next in
          guard next != family.language, let language = FamilyLanguage(rawValue: next) else {
            return
          }

          change.run("language", language) {
            await dependencies.family.choose(language, for: childID, key: $0)
          }
        }, shown: Text(verbatim: Self.ownName(family.language))
      ) {
        ForEach(Self.languages, id: \.language) {
          Text(verbatim: $0.name).tag($0.language.rawValue)
        }
      }
    } header: {
      SectionTitle(Text("How we reach you", tableName: "Family"))
    } footer: {
      NotSaved(problem: change.problem)
    }
  }

  private static func ownName(_ language: String) -> String {
    Locale(identifier: language).languageTitle(language)
  }

  private func symbol(of channel: SeenFamily.ContactsPayloadPayload.ChannelPayload) -> String {
    switch channel {
    case .email: "envelope"
    case .call: "phone"
    case .text, .whatsapp, .unrecognized: "iphone"
    }
  }
}

/// The child's adults, and what the office still has to answer.
private struct WhoPicksUp: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let family: SeenFamily
  let childID: String
  let change: OneChange

  var body: some View {
    // A list the school brought says who the parents are, and never who picks up.
    let isSaid = family.adults.contains(where: \.mayPickUp)

    Section {
      ForEach(family.adults, id: \.id) { adult in
        HStack(spacing: 8) {
          FaceRow(
            person: FacePerson(id: adult.id, initials: adult.initials), title: adult.name,
            facts: [
              adult.isMe
                ? String(localized: "This is you", table: "Family")
                : Relation.name(adult.relation),
              adult.mayPickUp
                ? nil
                : isSaid
                  ? String(localized: "Can’t pick them up", table: "Family")
                  : String(localized: "The office hasn’t said yet", table: "Family"),
            ].compactMap(\.self))

          if !adult.isMe,
            !family.asked.contains(where: { $0.what == "remove" && $0.name == adult.name })
          {
            RowAction(
              symbol: "person.badge.minus",
              label: Text("Ask to remove \(adult.name)", tableName: "Family"),
              isBusy: change.running == adult.id
            ) {
              ask(.remove(adultID: adult.id), adult.id)
            }
          }
        }
        .rowInsets(.all, 6)
      }

      ForEach(family.asked, id: \.id) { asked in
        let isRemoval = asked.what == "remove"

        WaitingRow(
          title: isRemoval
            ? Text("Remove \(asked.name)", tableName: "Family") : Text(verbatim: asked.name),
          fact: isRemoval ? nil : Relation.name(asked.relation),
          isBusy: change.running == asked.id
        ) {
          ask(.forget(requestID: asked.id), asked.id)
        }
      }

      AddRow(title: LocalizedStringResource("Add someone", table: "Family")) {
        router.show(sheet: AddAdultPage(childID: childID))
      }
    } header: {
      SectionTitle(Text("Who can pick them up", tableName: "Family"))
    } footer: {
      NotSaved(problem: change.problem)
    }
  }

  private func ask(_ ask: AdultAsk, _ name: String) {
    change.run(name, ask) { await dependencies.family.ask(ask, for: childID, key: $0) }
  }
}

/// What everyone at school who's with the child reads, in the school's words, and one way to say
/// it's wrong or something is missing. It changes nothing until the office does.
private struct WhatWeKnow: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let family: SeenFamily
  let childID: String
  let change: OneChange

  var body: some View {
    Section {
      ForEach(family.alerts, id: \.self) { alert in
        ListRow(alert) {
          RowSymbol("exclamationmark.circle").foregroundStyle(.warning)
        }
      }

      if let asked = family.askedAlert {
        WaitingRow(title: Text(verbatim: asked), isBusy: change.running == "alert") {
          change.run("alert", "") {
            await dependencies.family.correctAlert(nil, for: childID, key: $0)
          }
        }
      } else {
        AddRow(
          title: family.alerts.isEmpty
            ? LocalizedStringResource("Add an allergy or a medicine", table: "Family")
            : LocalizedStringResource(
              "Something is wrong or missing", table: "Family",
              comment:
                "To a parent, under what the school tells teachers about their child, such as an allergy."
            )
        ) {
          router.show(sheet: CorrectAlertPage(childID: childID))
        }
      }
    } header: {
      SectionTitle(Text("What everyone with your child knows", tableName: "Family"))
    } footer: {
      NotSaved(problem: change.problem)
    }
  }
}

/// A family's yes or no to AI for one child, and what changes with it.
private struct AIChoiceRow: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let choice: AIChoice
  let child: FamilyChild
  let change: OneChange

  var body: some View {
    // Shown as they said it while it saves. What isn't saved goes back by itself.
    let mayUse = change.running == "ai" ? choice.isMine : !choice.isMine

    Section {
      SettingToggle(
        isOn: Binding {
          mayUse
        } set: { next in
          change.run("ai", next) {
            await dependencies.family.sayAI(next, for: child.id, key: $0)
          }
        },
        title: Text(
          "AI may help \(child.name)", tableName: "Family",
          comment: "A switch on a family's page. On, the school's AI may help this child."),
        description: Text(verbatim: words(mayUse: mayUse)), systemImage: "sparkles")
    } header: {
      SectionTitle(Text("Artificial intelligence", tableName: "Family"))
    } footer: {
      NotSaved(problem: change.problem)
    }
  }

  private func words(mayUse: Bool) -> String {
    let name = child.name

    return [
      mayUse && !choice.isOther
        ? String(localized: "If you turn it off:", table: "Family") : nil,
      String(
        localized: "\(name) does the same work, without AI’s help. It counts the same.",
        table: "Family",
        comment: "What a family's no to AI changes for their child at school."),
      choice.isTranslated
        ? String(
          localized: "The school’s messages about \(name) are no longer translated for you.",
          table: "Family") : nil,
      mayUse && choice.isOther
        ? String(
          localized: "Off for now, because another adult in the family said no.", table: "Family")
        : nil,
    ].compactMap(\.self).joinedSentences()
  }
}
