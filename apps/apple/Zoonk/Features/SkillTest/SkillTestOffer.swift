import SwiftUI

struct SkillTestOffer: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(SkillTestStore.self) private var store
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @State private var selected: SkillTarget?
  let skill: PeopleSchema.OwnSkill
  let edit: () -> Void

  var body: some View {
    let tests = store.options(.skill(skill.id))
    let name = personSkillName(skill.name, skill.targetLanguage)
    let ready = tests.value?.options.filter { $0.testedAt == nil && $0.retryAt == nil } ?? []
    let picked =
      ready.first { $0.target == selected } ?? ready.first(where: \.isSuggested) ?? ready.first
    DetailsSheet(
      title: Text(verbatim: name),
      action: skill.isTyped
        ? SheetAction(
          label: Text("Edit skill", tableName: "People", comment: "Update a skill."),
          symbol: "pencil", perform: edit) : nil
    ) {
      if let options = tests.value {
        // One they passed at a level says so over the other levels.
        if !skill.skillFacts.isEmpty {
          Text(verbatim: skill.skillFacts.joinedFacts()).foregroundStyle(.mutedForeground)
            .listRowSeparator(.hidden)
        } else if ready.count > 1 {
          Text("Pick a level to test", tableName: "SkillTest").foregroundStyle(.mutedForeground)
            .listRowSeparator(.hidden)
        }
        if ready.isEmpty, let missed = options.options.first(where: { $0.retryAt != nil }),
          let retry = missed.retryAt
        {
          Button {
            guard let id = missed.failedId else { return }
            dismiss()
            router.open(.skillTest(.sitting(id)))
          } label: {
            HStack(spacing: 16) {
              DateLeaf(isoDate: PlanDate.today(retry))
              Text("Your next try", tableName: "SkillTest")
              Spacer(minLength: 0)
            }.disclosureChevron()
          }.tint(.primary).listRowSeparator(.hidden)
        } else {
          ForEach(ready, id: \.target) { option in
            let card = card(option, ready: ready, options: options)
            if ready.count == 1 {
              TestOfferCardView(card: card, isPicked: false, picks: false)
            } else {
              Button {
                selected = option.target
              } label: {
                TestOfferCardView(
                  card: card, isPicked: option.target == picked?.target, picks: true)
              }.buttonStyle(.plain).accessibilityAddTraits(
                option.target == picked?.target ? .isSelected : [])
            }
          }.listRowSeparator(.hidden)
        }
      } else if case .failed = tests.state {
        BrandPageFailure { await tests.refresh() }
      } else if tests.isRefreshing {
        ProgressView()
      }
      Button(action: edit) {
        if skill.projectIds.isEmpty && skill.roleIds.isEmpty {
          ListRow(Text("Show where you used it", tableName: "SkillTest")) {
            RowSymbol("photo")
          }.disclosurePlus()
        } else {
          ListRow(
            Text(
              "Where you used it", tableName: "People",
              comment: "Jobs and schools that show a skill.")
          ) {
            RowSymbol("photo")
          } trailing: {
            SkillWork(pictures: skill.pictures, brands: skill.brands)
          }.disclosureChevron()
        }
      }.tint(.primary)
    } footer: {
      if skill.isTyped || picked != nil {
        VStack(spacing: 8) {
          if let route = picked?.route(replacing: skill.isTyped ? skill.id : nil) {
            PracticeMainButton(title: SkillTestRoute.take) {
              dismiss()
              router.open(.skillTest(route))
            }
          }
          if skill.isTyped {
            // With no test to take, learning it is what's left to do.
            if picked == nil, tests.value != nil {
              PracticeMainButton(title: Self.learn) { learn(name) }
            } else {
              Button {
                learn(name)
              } label: {
                Text(Self.learn).frame(maxWidth: .infinity)
              }.buttonStyle(.outline).controlSize(.large)
            }
          }
        }
      }
    }.loads(tests)
  }

  private static let learn = LocalizedStringResource("Learn this", table: "People")

  private func learn(_ name: String) {
    dismiss()
    router.startGoal(
      SentGoal(
        words: String(
          localized: "Learn \(name)", table: "People",
          comment: "What the learner wants to study.")), onboarding: onboarding)
  }

  private static func pass(_ mark: String) -> String {
    String(
      localized: "Pass for a <check></check> on your page", table: "SkillTest",
      comment: "On the one test a skill has: what passing gives. <check></check> is a check mark."
    ).replacing("<check></check>", with: mark)
  }

  private static var markedPass: AttributedString {
    var text = AttributedString(pass("✓"))
    if let mark = text.range(of: "✓") { text[mark].foregroundColor = .success }
    return text
  }

  private func card(
    _ option: SkillOption, ready: [SkillOption], options: SkillOptions
  ) -> TestOfferCard {
    if ready.count == 1 {
      return TestOfferCard(
        id: .testOut,
        label: Self.pass("✓"), title: Text(Self.markedPass),
        minutes: options.moreTime ? options.passRules.extendedMinutes : options.passRules.minutes)
    }
    let level = option.target.levelName
    let sameTitle = Set(ready.map(\.title)).count == 1
    let label = sameTitle ? level : [option.target.name(option.title), level].joinedFacts()
    return TestOfferCard(
      id: .testOut, label: label,
      line: option.target.isLanguage
        ? PlacementTestCopy.levelLabel(level) : option.topics.joined(separator: ", "))
  }
}

extension SkillTestRoute {
  static let take = LocalizedStringResource(
    "Take the test", table: "SkillTest", comment: "Opens the test of someone’s skill.")
}
