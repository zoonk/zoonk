import SwiftUI
import ZoonkSchoolsAPI

/// What signs a student's lessons, where their place has something that does.
struct SigningOffer: Hashable, Sendable {
  let name: String
  let classSubjectID: String
  let personID: String
  let isMath: Bool
  let isOn: Bool

  /// Nil for a translator this build doesn't have.
  init?(_ signing: SchoolSchemas.Signing) {
    guard signing.translator == .vlibras else { return nil }
    name = signing.name
    classSubjectID = signing.classSubjectId
    personID = signing.personId
    isMath = signing.isMath
    isOn = signing.isOn
  }
}

/// A student's one choice of having their lessons signed, kept with them for any device. A task keeps
/// it, and nothing of it shows until the school offers it.
@MainActor
@Observable
final class SigningChoice {
  private(set) var offer: SigningOffer?
  private(set) var isOn = false
  /// The translator is over what's on the screen.
  var isOpen = false
  /// Something is on the screen that may be signed.
  var hasWords = false
  private(set) var hasFailed = false
  private var isMath = false
  @ObservationIgnored private var student: StudentStore?

  /// Each read says it again; what they chose here stays.
  func take(_ offer: SigningOffer?, _ student: StudentStore) {
    guard self.offer == nil, let offer else { return }
    self.offer = offer
    self.student = student
    isOn = offer.isOn
    isMath = offer.isMath
  }

  func switchTo(_ next: Bool) {
    guard let offer, let student else { return }
    show(next)

    Task {
      switch await student.switchSigning(offer, to: next) {
      case .done(.done(let isMath)): self.isMath = isMath
      case .obsolete: break
      case .done, .failed:
        show(!next)
        hasFailed = true
      }
    }
  }

  /// Whoever turns it on wants it now. On the next page it waits for a press.
  private func show(_ next: Bool) {
    hasFailed = false
    isOn = next
    isOpen = next
  }

  func write(_ words: String) -> String {
    isMath ? SignedWords.fractions(in: words) : words
  }
}

/// In the menu of a lesson, practice and a test.
struct SigningItem: View {
  let choice: SigningChoice

  var body: some View {
    if let offer = choice.offer {
      Toggle(isOn: Binding(get: { choice.isOn }, set: { choice.switchTo($0) })) {
        Label {
          Text(verbatim: offer.name)
          if choice.hasFailed { Text(NotSavedLine.words) }
        } icon: {
          Image(systemName: "hand.raised")
        }
      }
    }
  }
}

extension View {
  /// Opens and closes the translator, beside the menu. It isn't there while there's nothing to sign,
  /// such as a question a teacher wrote.
  func signButton(_ choice: SigningChoice?) -> some View {
    toolbar {
      if let choice, let offer = choice.offer, choice.isOn, choice.hasWords {
        ToolbarItem(placement: .primaryAction) {
          Button {
            choice.isOpen.toggle()
          } label: {
            Text(verbatim: offer.name)
          }
          .accessibilityAddTraits(choice.isOpen ? .isSelected : [])
        }
      }
    }
  }

  /// The translator over what's on the screen, for a student who turned it on. `words` is nil while
  /// there's nothing to sign.
  func signed(_ choice: SigningChoice, words: String?) -> some View {
    overlay(alignment: .bottomTrailing) {
      if choice.isOn { Signer(choice: choice, words: words.map(choice.write)) }
    }
    .onChange(of: words != nil, initial: true) { _, hasWords in choice.hasWords = hasWords }
  }
}

extension StudentStore {
  /// Answers whether the subject is one whose fractions are written as digits.
  func switchSigning(_ offer: SigningOffer, to isOn: Bool) async
    -> MutationResult<SchoolAnswer<Bool>>
  {
    await cache.change { [client] session in
      try await client.change(session) {
        try await $0.switchSigning(
          headers: .init(idempotencyKey: $1),
          body: .json(
            .init(
              classSubjectId: offer.classSubjectID, isOn: isOn, personId: offer.personID))
        ).ok.body.json.data.isMath
      }
    }
  }
}

@MainActor
extension SignedWords {
  static func of(_ question: PracticeQuestion) -> String? {
    said([question.context, question.question] + question.options)
  }

  /// What a step of a lesson says.
  static func of(_ step: LessonStep) -> String? {
    switch step.content {
    case .activity(let content): said([content.prompt])
    case .check(let content):
      said([content.context, content.question] + content.options.map(\.text))
    case .explanation(let content): said([content.title, content.text])
    case .hook(let content):
      content.variant == .text
        ? said([content.text])
        : said([content.question] + (content.options ?? []).map(\.text))
    case .spokenAnswer(let content, _): said([content.prompt])
    case .summary(let content): said(content.ideas.map(\.text))
    case .typedAnswer(let content): said([content.context, content.question])
    case .workedExample(let content): said([content.title, content.problem])
    case .language, .unsupported: nil
    }
  }

  private static func said(_ parts: [String?]) -> String? {
    join(parts, plain: LessonRichText.plain)
  }
}
