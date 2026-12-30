import SwiftUI

/// Someone's own words for a company, from its page. Pressing the button is what agrees to sending
/// them, and nothing says who did, so it never says the company answers.
@MainActor
@Observable
final class CompanyAsk {
  private static let mostWords = 300

  enum Outcome: Equatable {
    case failed
    case sent
  }

  /// What the field at the page's end holds.
  var words = ""
  let request = VisitRequest<Outcome>()
  /// What the outcome is about: other words can be sent again.
  private var asked = ""

  func outcome(of words: String) -> Outcome? { asked == words ? request.outcome : nil }

  func send(_ typed: String, to brand: Brand, store: BrandsStore) {
    let words = String(
      typed.trimmingCharacters(in: .whitespacesAndNewlines).prefix(Self.mostWords))
    guard !words.isEmpty, !request.isRunning, outcome(of: typed) != .sent else { return }
    asked = typed
    request.run { await store.ask(words, brandSlug: brand.slug) ? .sent : .failed }
  }

  func leave() {
    if request.outcome == .sent { words = "" }
    request.leave()
  }
}

/// `words` are the ones a field on the page already has.
struct SendToCompany: View {
  @Environment(BrandsStore.self) private var store

  let ask: CompanyAsk
  let brand: Brand
  let words: String

  var body: some View {
    let outcome = ask.outcome(of: words)

    VStack(alignment: .leading, spacing: 8) {
      if outcome == .sent {
        let sent = String(
          localized: "Sent to \(brand.name)", table: "Brands",
          comment:
            "Once a visitor's words went to a company. Nobody answers them here, so it promises nothing. The value is its name."
        )
        HStack(spacing: 8) {
          StatusMark(status: .done)
          Text(verbatim: sent).typeStyle(.body.weight(.medium))
        }
        .foregroundStyle(Color(.foreground))
        .frame(minHeight: ZoonkButtonStyle.height(.large))
        .announcesStatus(sent)
      } else {
        BusyButton(isBusy: ask.request.isRunning) {
          ask.send(words, to: brand, store: store)
        } label: {
          Text(
            "Send this to \(brand.name)", tableName: "Brands",
            comment:
              "Sends a company what a visitor of its page wants to know or do, in the words they typed. The value is its name."
          )
        }
        .buttonStyle(.outline)
        .controlSize(.large)
        .disabled(words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
      }

      if outcome == .failed {
        FailureLine(
          message: LocalizedStringResource(
            "That didn’t go through. Try again.", table: "Brands")
        )
        .typeStyle(.note)
      }
    }
    .listRowSeparator(.hidden)
  }
}

/// The last thing on a brand's page: what someone still wants, in their own words. A company that
/// runs its page gets them; on the page of one nobody claimed they start a plan on Zoonk.
struct AskSection: View {
  @FocusState private var isFocused: Bool

  @Bindable var ask: CompanyAsk
  let brand: Brand

  var body: some View {
    Section {
      // One row, so the button comes up over the keyboard with its field.
      VStack(alignment: .leading, spacing: 12) {
        LabeledTextField(
          text: $ask.words, prompt: brand.kind == .company ? BrandWords.wanted : Text(verbatim: ""),
          axis: .vertical
        ) { title }
        .typeStyle(.body)
        .lineLimit(1...5)
        .focused($isFocused)
        .fieldBorder(isFocused: isFocused)

        if brand.kind == .company {
          SendToCompany(ask: ask, brand: brand, words: ask.words)
        } else {
          StartOnZoonk(words: ask.words)
        }
      }
      .modifier(RevealFocusedField(isFocused: isFocused, anchor: .bottom))
      .rowInsets(.top, 0)
      .countsAsUnsentWork(!ask.words.isEmpty && ask.outcome(of: ask.words) != .sent)
      .listRowSeparator(.hidden)
    } header: {
      SectionTitle(title, role: .section)
    }
  }

  private var title: Text {
    brand.kind == .company
      ? Text(
        "Looking for something else?", tableName: "Brands",
        comment:
          "Over the field at the end of a company's page, for someone who didn't find what they came for."
      ) : BrandWords.wanted
  }
}

/// On the page of a company nobody claimed, what someone wants starts a plan with their words.
struct StartOnZoonk: View {
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding

  let words: String

  var body: some View {
    let wanted = words.trimmingCharacters(in: .whitespacesAndNewlines)

    Button {
      router.startGoal(SentGoal(words: wanted), onboarding: onboarding)
    } label: {
      Text("Build my plan", tableName: "Brands")
    }
    .buttonStyle(.outline)
    .controlSize(.large)
    .disabled(wanted.isEmpty)
    .listRowSeparator(.hidden)
  }
}

enum BrandWords {
  @MainActor static let wanted = Text(
    "What do you want to do?", tableName: "Brands",
    comment: "Names a field for someone's own words on a brand's page.")

  /// The tab with what a page teaches: a company makes lessons, and Zoonk writes courses.
  static func lessons(of brand: Brand) -> Text {
    brand.kind == .company
      ? Text("Lessons", tableName: "Brands") : Text("Courses", tableName: "Brands")
  }
}
