import Foundation

struct LearningPreferences: Equatable, Sendable {
  var buddy: BuddyChoice
  var buddyPicked: Bool
  var availableGlasses: [BuddyGlasses]
  var soundsEnabled: Bool
  /// Drawings of a neck are mirrored.
  var leftHanded = false
  /// Where the learner says they live, named in the app's language; nil when they haven't said.
  var homeCountry: CountryChoice? = nil
  /// The countries its picker offers first.
  var suggestedCountries: [CountryChoice] = []
}

enum PreferencesUpdate: Equatable, Sendable {
  case buddy(BuddyChoice)
  case homeCountry(CountryChoice)
  case leftHanded(Bool)
  /// The summary shows it, so it changes nothing here.
  case shareUsageData(Bool)
  case soundsEnabled(Bool)

  func applied(to preferences: LearningPreferences) -> LearningPreferences {
    var next = preferences

    switch self {
    case .buddy(let buddy):
      next.buddy = buddy
      next.buddyPicked = true
    case .homeCountry(let country):
      next.homeCountry = country
    case .leftHanded(let isLeftHanded):
      next.leftHanded = isLeftHanded
    case .shareUsageData:
      break
    case .soundsEnabled(let enabled):
      next.soundsEnabled = enabled
    }

    return next
  }

  /// `preferences` with the setting this update changes as `source` has it.
  func copied(from source: LearningPreferences, to preferences: LearningPreferences)
    -> LearningPreferences
  {
    var next = preferences

    switch self {
    case .buddy:
      next.buddy = source.buddy
      next.buddyPicked = source.buddyPicked
    case .homeCountry:
      next.homeCountry = source.homeCountry
      next.suggestedCountries = source.suggestedCountries
    case .leftHanded:
      next.leftHanded = source.leftHanded
    case .shareUsageData:
      break
    case .soundsEnabled:
      next.soundsEnabled = source.soundsEnabled
    }

    return next
  }

  var body: Components.Schemas.LearningProfileUpdate? {
    switch self {
    case .buddy(let buddy):
      buddy.input.map { .init(buddy: .init(value1: $0)) }
    case .homeCountry(let country):
      .init(homeCountry: country.code)
    case .leftHanded(let isLeftHanded):
      .init(leftHanded: isLeftHanded)
    case .shareUsageData(let shares):
      .init(shareUsageData: shares)
    case .soundsEnabled(let enabled):
      .init(soundsEnabled: enabled)
    }
  }
}

/// What undoing a memory change did, on the About you page and in the buddy's answers.
enum MemoryUndo: Equatable, Sendable {
  /// One of the changes was undone or changed since, which no retry undoes.
  case changedSince
  case failed
  case undoing
  case undone

  var canUndo: Bool {
    self == .failed
  }
}

struct LearnerMemory: Equatable, Sendable {
  var enabled: Bool
  var facts: [MemoryFact]
}

struct MemoryFact: Equatable, Identifiable, Sendable {
  static let statementLimit = 300

  enum Category: String, Sendable {
    case goals
    case background
    case routine
    case preferences
    case learning
    case context
  }

  enum Source: Equatable, Sendable {
    case call
    case chat
    case noticed
    case told
  }

  let id: String
  var statement: String
  let category: Category
  let source: Source?
  let createdAt: Date
  /// The About you question this fact answers, whose row shows it.
  var profileQuestion: ProfileQuestion?
}

/// What a free account can do; nil means no cap.
struct FreePlan: Decodable, Equatable, Sendable {
  let activeGoals: Int?
  let guestLessons: Int?
  let lessonsPer30Days: Int?
  let tutorMessagesPerDay: Int?
  let tutorMessagesPer30Days: Int?
  let uploadsPerDay: Int?

  /// The buddy's free messages, with the monthly cap when the plan has one.
  var buddyLine: LocalizedStringResource? {
    guard let day = tutorMessagesPerDay else {
      return nil
    }

    guard let month = tutorMessagesPer30Days else {
      return LocalizedStringResource(
        "An AI study buddy: \(day) messages a day", table: "Subscriptions",
        locale: .appLanguage, comment: "Free plan: the study buddy's daily messages")
    }

    return LocalizedStringResource(
      "An AI study buddy: \(day) messages a day, up to \(month) a month", table: "Subscriptions",
      locale: .appLanguage)
  }
}

struct PlanAllowance: Equatable, Sendable {
  struct Cap: Equatable, Sendable {
    var limit: Int?
    var used = 0
    /// A monthly cap's next use, once it's reached.
    var availableAt: Date?

    var isReached: Bool { limit.map { used >= $0 } ?? false }

    /// How many of what's held to let go before one more fits. A guest's goals join an account's on
    /// sign-in, so a learner can study more goals than the limit.
    var pausesNeeded: Int { limit.map { max(0, used - $0 + 1) } ?? 0 }

    var needsSeveralPauses: Bool { pausesNeeded > 1 }
  }

  struct UnfinishedLesson: Equatable, Sendable {
    let id: String
    /// How much of it is done, from 0 to 1.
    let share: Double
    let title: String
  }

  let tier: LearnerTier
  /// The company that pays for anything they learn on their own.
  var coveredBy: String?
  /// Goals followed at once.
  var activeGoals = Cap()
  var newGoalsTotal = Cap()
  var newGoalsToday = Cap()
  /// Over the last 30 days.
  var newGoalsMonthly = Cap()
  /// Each kind's caps, as Learn reads them.
  var items: LearnerAllowance?
  /// The last lesson they started outside their goals this week and didn't finish.
  var unfinishedLesson: UnfinishedLesson?

  /// A free learner's uploads from three left, with the limit once none are; `spent` counts the
  /// uploads a page started since this read.
  func shownUploads(spent: Int = 0) -> (allowance: Allowance, limit: HelpLimit?)? {
    items?.spending(spent, of: .upload).shown(.upload)
  }
}

extension LearningPreferences {
  init(_ profile: Components.Schemas.LearningProfile) {
    self.init(
      buddy: BuddyChoice(
        kind: BuddyKind(rawValue: profile.buddy.kind.rawValue) ?? .zu,
        name: profile.buddy.name,
        glasses: BuddyGlasses(rawValue: profile.buddy.glasses.rawValue) ?? .round),
      buddyPicked: profile.buddy.picked,
      availableGlasses: profile.availableGlasses.compactMap { BuddyGlasses(rawValue: $0.rawValue) },
      soundsEnabled: profile.soundsEnabled,
      leftHanded: profile.leftHanded,
      homeCountry: profile.homeCountry.map { code in
        CountryChoice(code: code, name: profile.homeCountryName ?? code, isHome: true)
      },
      suggestedCountries: .init(suggested: profile.suggested))
  }
}

extension MemoryFact {
  init(_ fact: Components.Schemas.MemoryFact) {
    let source: Source? =
      switch (fact.origin, fact.source?.value1.kind) {
      case (.noticed, _): .noticed
      case (.unrecognized, _), (_, .unrecognized): nil
      case (_, .call): .call
      case (_, .chat): .chat
      case (_, .onboarding), (_, .profile), (_, nil): .told
      }

    self.init(
      id: fact.id,
      statement: fact.statement,
      category: Category(rawValue: fact.category.rawValue) ?? .context,
      source: source,
      createdAt: fact.createdAt,
      profileQuestion: fact.source?.value1.kind == .profile
        ? fact.source?.value1.id.flatMap(ProfileQuestion.init(rawValue:)) : nil)
  }
}

extension PlanAllowance {
  init(_ allowance: Components.Schemas.AllowanceResponse) {
    let goals = allowance.items.first { $0.kind == .goal }

    self.init(
      tier: LearnerTier(rawValue: allowance.tier.rawValue) ?? .free,
      coveredBy: allowance.coveredBy,
      activeGoals: Cap(limit: allowance.activeGoals.limit, used: allowance.activeGoals.used),
      newGoalsTotal: Cap(limit: goals?.totalLimit, used: goals?.usedTotal ?? 0),
      newGoalsToday: Cap(limit: goals?.dailyLimit, used: goals?.usedToday ?? 0),
      newGoalsMonthly: Cap(
        limit: goals?.rollingLimit, used: goals?.usedLast30Days ?? 0,
        availableAt: goals?.availableAt),
      items: LearnerAllowance(
        tier: allowance.tier.rawValue,
        items: allowance.items.compactMap { item in
          guard let kind = LearnerAllowance.Item.Kind(rawValue: item.kind.rawValue) else {
            return nil
          }
          return LearnerAllowance.Item(
            kind: kind, remaining: item.remaining, dailyLimit: item.dailyLimit,
            rollingLimit: item.rollingLimit, totalLimit: item.totalLimit,
            usedToday: item.usedToday, usedLast30Days: item.usedLast30Days,
            usedTotal: item.usedTotal, availableAt: item.availableAt)
        }),
      unfinishedLesson: allowance.unfinishedLesson.map {
        UnfinishedLesson(id: $0.id, share: $0.share, title: $0.title)
      })
  }
}
