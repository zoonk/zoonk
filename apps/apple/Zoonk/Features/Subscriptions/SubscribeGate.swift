import SwiftUI

struct GateWords: View {
  var title: Text?
  var line: Text?

  /// A wide bottom bar's note ends with its buttons.
  @Environment(\.multilineTextAlignment) private var textAlignment

  private var alignment: HorizontalAlignment { textAlignment == .trailing ? .trailing : .leading }

  var body: some View {
    VStack(alignment: alignment, spacing: 2) {
      if let title {
        title
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))
      }

      if let line {
        // A short break's wait counts down here without the line changing width.
        line
          .typeStyle(.body)
          .monospacedDigit()
          .foregroundStyle(.mutedForeground)
      }
    }
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: Alignment(horizontal: alignment, vertical: .center))
  }
}

extension BarNote {
  /// What needs a subscription, over a bar whose main action is `SubscribeButton`.
  static func gate(_ title: LocalizedStringResource) -> BarNote {
    BarNote {
      GateWords(title: Text(title)).announcesAlert(String(localized: title))
    }
  }
}

struct SubscribeButton: View {
  @Environment(AppRouter.self) private var router

  /// Replaces opening the subscription here, where the screen must close first.
  var action: (() -> Void)?

  var body: some View {
    Button {
      if let action {
        action()
      } else {
        router.present(.subscription)
      }
    } label: {
      Text(
        "Subscribe", tableName: "Subscriptions",
        comment: "Opens the subscription from a feature or limit that needs one")
    }
    .onAppear {
      UsageAnalytics.track(.subscriptionGateShown)
    }
  }
}

/// Main's `SubscribeGate`: in place of what the learner tried, what stopped as the title, at most
/// one line, and "Subscribe". Nothing announces it before the try. `action` is a second way on
/// that isn't paying, such as their Plan.
struct SubscribeGate<Action: View>: View {
  /// None where the screen's own title already says what stopped.
  let title: Text?
  var line: Text?
  @ViewBuilder var action: Action

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      GateWords(title: title, line: line)

      HStack(spacing: 8) {
        SubscribeButton()
        action
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    }
    .accessibilityElement(children: .contain)
  }
}

extension SubscribeGate where Action == EmptyView {
  init(title: Text?, line: Text? = nil) {
    self.init(title: title, line: line) {
      EmptyView()
    }
  }
}

/// `SubscribeGate`'s place for a guest, whose one way on is an account: what stopped, and "Create
/// a free account" beside "Log in", as main's sign-up gate.
struct CreateAccountGate: View {
  var title: Text?
  var line: Text?

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      GateWords(title: title, line: line)

      HStack(spacing: 8) {
        LimitWayOn(limit: .signUpRequired, carriesIcon: true)
          .buttonStyle(.outline)

        LogInButton()
          .buttonStyle(.ghost)
      }
      .controlSize(.small)
    }
    .accessibilityElement(children: .contain)
  }
}

struct LimitWords {
  var title: LocalizedStringResource?
  var line: LocalizedStringResource?

  /// The words as one sentence, for a place that holds plain text: "{title}. {line}".
  var sentence: LocalizedStringResource? {
    guard let title, let line else {
      return title ?? line
    }

    return LocalizedStringResource(
      "\(title). \(line)", table: "Subscriptions",
      comment:
        "[text-pair] A notice that something the learner uses ran out, as one line: {title} says what ran out, such as \"You've used your uploads\", and {line} when more comes back, such as \"More on November 22.\""
    )
  }

  var said: String {
    sentence.map { String(localized: $0) } ?? ""
  }
}

/// Main's limit notices, as the limit's row (`LimitRow`): what's limited, the allowance as cells
/// where the screen knows it, the day more comes back and the way on. VoiceOver hears the same as a
/// sentence. A short break, a missing account or words a screen wrote itself have nothing to draw,
/// so the words are the row's. A guest creates an account, a free learner subscribes, and a
/// subscriber or a short break has no way on.
struct LimitNotice: View {
  @Environment(\.legibilityWeight) private var legibility

  let limit: HelpLimit
  /// Read at the gate's clock, so words about a day or a short break's wait follow it while the
  /// notice is open.
  let words: (Date) -> LimitWords
  /// What's limited, which names the row; nil where the screen wrote its own words.
  var kind: HelpLimit.Kind??
  var allowance: Allowance?
  /// A lock unless the row says another, such as the paperclip for uploads.
  var mark = "lock"
  /// `.large` where its way on takes a large action's place, such as Run.
  var actionSize = ControlSize.small

  init(limit: HelpLimit, words: @escaping (Date) -> LimitWords) {
    self.limit = limit
    self.words = words
  }

  init(limit: HelpLimit, words: LimitWords) {
    self.init(limit: limit) { _ in words }
  }

  init(
    limit: HelpLimit, kind: HelpLimit.Kind? = nil, allowance: Allowance? = nil,
    mark: String = "lock", actionSize: ControlSize = .small
  ) {
    self.init(limit: limit) { now in limit.words(kind, now: now) }
    self.kind = .some(kind)
    self.allowance = allowance
    self.mark = mark
    self.actionSize = actionSize
  }

  var body: some View {
    LimitClock(limit: limit) { now in
      row(words(now), now: now)
    }
  }

  private func row(_ words: LimitWords, now: Date) -> some View {
    let isOpen = limit.isOpen(at: now)
    let when = limit.comesBackDay(now: now)
    let label = kind.flatMap { limit.rowLabel($0) }
    let drawn = label != nil && when != nil && !isOpen

    return LimitRow(
      mark: limit.isShortBreak ? "timer" : isOpen ? "lock.open" : mark,
      label: drawn ? label.map { Text($0) } : nil,
      said: said(words, muted: !drawn),
      allowance: drawn ? allowance : nil,
      when: drawn ? when.map { Text($0) } : nil
    ) {
      if !isOpen {
        LimitWayOn(limit: limit, carriesIcon: true)
          .buttonStyle(.outline)
          .controlSize(actionSize)
      }
    }
  }

  /// What stopped and its one line, the line muted after the title where nothing is drawn.
  private func said(_ words: LimitWords, muted: Bool) -> Text? {
    switch (words.title, words.line) {
    case (let title?, let line?):
      muted
        ? Text(
          "\(Text(title))\n\(Text(line).typeWeight(.regular, legibility: legibility).foregroundStyle(.mutedForeground))"
        )
        : Text("\(Text(title)) \(Text(line))")
    case (let title?, nil): Text(title)
    case (nil, let line?): Text(line)
    case (nil, nil): nil
    }
  }
}

/// Main's way on from a limit, for any screen that shows one: a guest creates a free account, a
/// free learner subscribes, and a subscriber has none. The caller styles it and hides it once the
/// limit's day has come (`isOpen(at:)`).
struct LimitWayOn: View {
  @Environment(AppRouter.self) private var router

  let limit: HelpLimit
  /// Replaces opening sign-up here, where the screen must close first.
  var createAccount: (() -> Void)?
  /// Beside other words, "Create a free account" leads with its icon, as main's
  /// `CreateAccountLink`; as a screen's main action it carries none.
  var carriesIcon = false

  var body: some View {
    if limit.needsAccount {
      BusyButton(isBusy: false, icon: carriesIcon ? .createAccount : nil) {
        if let createAccount {
          createAccount()
        } else {
          router.present(.signIn)
        }
      } label: {
        Text(
          "Create a free account", tableName: "Subscriptions",
          comment: "Opens sign-up for a guest who reached what they can try without an account")
      }
    } else if limit.offersSubscription {
      SubscribeButton()
    }
  }
}

/// `LimitWayOn`'s other action in a bar with no other: a guest may already have an account.
struct LimitLogIn: View {
  let limit: HelpLimit

  var body: some View {
    if limit.needsAccount {
      LogInButton()
        .quietAction()
    }
  }
}

extension HelpLimit {
  /// What ran out, which the gate's title names; without one it's the small help (speech, a
  /// writing check).
  enum Kind {
    case lessons
    case messages
    case explanations
    case quickExplanations
    case mindMaps
    case previews
    case goals
    case uploads
    case questions
    case callTime
    case runs
  }

  /// Main's limit words: what ran out as the title, when more comes back as the line. A monthly
  /// cap's day comes from `availableAt`, read at `now` in the learner's own time zone. Subscribing is
  /// the button beside them, so only a `sentence` with no button mentions it.
  func words(
    _ kind: Kind? = nil, now: Date = .now, calendar: Calendar = .current,
    mentionSubscription: Bool = false
  ) -> LimitWords {
    switch self {
    case .slowDown(let until):
      LimitWords(line: Self.waitLine(seconds: Int(until.timeIntervalSince(now).rounded(.up))))
    case .signUpRequired:
      LimitWords(
        title: LocalizedStringResource(
          "This needs a free account", table: "Subscriptions",
          comment: "A guest tried something that needs a signed-up account"))
    case .limitReached(_, .guest), .usedUp(.guest, _):
      LimitWords(title: Self.guestTitle(kind))
    case .usedUp where kind == .lessons && isOpen(at: now):
      isPaused ? Self.lessonsBack : Self.freeLessonReady
    case .usedUp where kind == .callTime && isOpen(at: now):
      LimitWords(title: Self.callTimeBack, line: Self.tryAgainNow)
    // Once the day has come nothing ran out, so no title says it did.
    case .usedUp where isOpen(at: now):
      LimitWords(line: Self.tryAgainNow)
    case .usedUp(_, let availableAt):
      LimitWords(
        title: isPaused && kind != .callTime ? Self.pausedTitle(kind) : Self.usedUpTitle(kind),
        line: availableAt.flatMap {
          Self.moreOn(
            Self.openingDay($0, now: now, calendar: calendar),
            mentionSubscription: mentionSubscription)
        })
    case .limitReached(.total, _):
      LimitWords(title: Self.usedUpTitle(kind))
    case .limitReached(.day, _):
      LimitWords(
        title: Self.todayTitle(kind),
        line: Self.moreTomorrow(mentionSubscription: mentionSubscription))
    }
  }

  /// Main's `useHeldLessonLine`: what holds a lesson as one line, beside a button that already says
  /// the way on.
  var heldLessonLine: String {
    needsAccount
      ? String(
        localized: "Keep going with a free account. Everything you learned comes with you.",
        table: "Session",
        comment:
          "On a guest's next lesson once their lessons without an account are used, over Create a free account"
      ) : words(.lessons).said
  }

  /// Main's `useComesBackDay`: the day a used-up cap comes back, in a word or two for a limit's
  /// row ("Back tomorrow", "Back on Dec 27"), with nothing once it's back, for a guest or for a cap
  /// that never comes back.
  func comesBackDay(now: Date = .now, calendar: Calendar = .current) -> String? {
    let tomorrow = String(
      localized: "Back tomorrow", table: "Subscriptions",
      comment:
        "On a row that shows something the learner uses ran out, such as their free lessons: it comes back tomorrow. Beside what ran out, with no sentence around it."
    )

    switch self {
    case .limitReached(.day, let tier) where tier != .guest:
      return tomorrow
    case .usedUp(let tier, let availableAt?) where tier != .guest:
      switch Self.openingDay(availableAt, now: now, calendar: calendar) {
      case .open: return nil
      case .tomorrow: return tomorrow
      case .today:
        return String(
          localized: "Back later today", table: "Subscriptions",
          comment:
            "On a row that shows something the learner uses ran out, such as their free lessons: it comes back later the same day. Beside what ran out, with no sentence around it."
        )
      case .on:
        let date = PlanDate.moment(availableAt, year: .never, now: now, timeZone: calendar.timeZone)
        return String(
          localized: "Back on \(date)", table: "Subscriptions",
          comment:
            "On a row that shows something the learner uses ran out, such as their free lessons: the day it comes back, such as “Dec 27”. Beside what ran out, with no sentence around it."
        )
      }
    default:
      return nil
    }
  }

  /// Main's `useComesBackReadout`: when more comes back, as the readout beside what's left ("more
  /// on Dec 27", "more tomorrow"), its day the strong run.
  func comesBackReadout(now: Date = .now, calendar: Calendar = .current) -> AttributedString? {
    switch self {
    case .limitReached(.day, let tier) where tier != .guest:
      return AttributedString(localized: "more **tomorrow**", table: "Subscriptions")
    case .usedUp(let tier, let availableAt?) where tier != .guest:
      switch Self.openingDay(availableAt, now: now, calendar: calendar) {
      case .open:
        return nil
      case .tomorrow:
        return AttributedString(localized: "more **tomorrow**", table: "Subscriptions")
      case .today:
        return AttributedString(localized: "more **later today**", table: "Subscriptions")
      case .on:
        let day = PlanDate.moment(availableAt, year: .never, now: now, timeZone: calendar.timeZone)
        return AttributedString(localized: "more on **\(day)**", table: "Subscriptions")
      }
    default:
      return nil
    }
  }

  func rowLabel(_ kind: Kind?) -> LocalizedStringResource? {
    switch kind {
    case .lessons where isMonthly && !isPaused:
      LocalizedStringResource(
        "Free lessons", table: "Subscriptions",
        comment:
          "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back."
      )
    case .lessons:
      LocalizedStringResource(
        "New lessons", table: "Subscriptions",
        comment:
          "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back."
      )
    case .messages:
      LocalizedStringResource(
        "Messages", table: "Subscriptions",
        comment:
          "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back."
      )
    case .explanations, .quickExplanations:
      LocalizedStringResource(
        "Explanations", table: "Subscriptions",
        comment:
          "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back."
      )
    case .mindMaps:
      LocalizedStringResource(
        "New maps", table: "Subscriptions",
        comment:
          "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back."
      )
    case .previews: nil
    case .uploads:
      LocalizedStringResource(
        "Uploads", table: "Subscriptions",
        comment:
          "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back."
      )
    case .questions:
      LocalizedStringResource(
        "Questions", table: "Subscriptions",
        comment:
          "[question-label] On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back."
      )
    case .callTime:
      LocalizedStringResource(
        "Call time", table: "Subscriptions",
        comment:
          "[quota-label] On a row that shows the learner's time for voice calls ran out: what it is, in a word or two, beside the day more comes back."
      )
    case .runs:
      LocalizedStringResource(
        "Code runs", table: "Subscriptions",
        comment:
          "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back."
      )
    case .goals:
      nil
    case nil:
      LocalizedStringResource(
        "Limit reached", table: "Subscriptions",
        comment:
          "On a row that shows the learner used up something for now, where the row can't name what: beside the day more comes back."
      )
    }
  }

  /// `words` as one sentence with no button beside it, so it also says that subscribing lifts the cap.
  func sentence(_ kind: Kind? = nil, now: Date = .now) -> LocalizedStringResource {
    words(kind, now: now, mentionSubscription: offersSubscription).sentence
      ?? Self.usedUpTitle(kind)
  }

  static let freeLessonReady = LimitWords(
    title: LocalizedStringResource("Your next free lesson is ready", table: "Subscriptions"))

  private static let lessonsBack = LimitWords(
    title: LocalizedStringResource("New lessons are back", table: "Subscriptions"))

  private static func pausedTitle(_ kind: Kind?) -> LocalizedStringResource {
    kind == .lessons
      ? LocalizedStringResource("New lessons are paused for now", table: "Subscriptions")
      : LocalizedStringResource("This is paused for now", table: "Subscriptions")
  }

  private static let callTimeBack = LocalizedStringResource(
    "Your call time is back", table: "Subscriptions",
    comment:
      "The title over \"You can try again now.\" once a call the learner's call time stopped can be made again."
  )

  static let tryAgainNow = LocalizedStringResource(
    "You can try again now.", table: "Subscriptions",
    comment:
      "The line under the title of a notice that something the learner uses ran out, such as their messages to the study buddy or their free lessons: when more comes back."
  )

  /// Main's slow-down line: the wait left, in seconds under a minute and in minutes above, and
  /// once it's over that the learner can try again.
  static func waitLine(seconds: Int) -> LocalizedStringResource {
    if seconds <= 0 {
      return tryAgainNow
    }

    if seconds < 60 {
      return LocalizedStringResource(
        "Take a short break. You can try again in \(seconds) seconds.", table: "Subscriptions",
        comment:
          "The line of a notice that the learner sent too many requests in a short time, such as questions to their study buddy, and must wait before the next one. It counts down every second until they can try again."
      )
    }

    let minutes = (seconds + 59) / 60

    return LocalizedStringResource(
      "Take a short break. You can try again in \(minutes) minutes.", table: "Subscriptions",
      comment:
        "The line of a notice that the learner sent too many requests in a short time, such as questions to their study buddy, and must wait before the next one. It counts down every minute until they can try again."
    )
  }

  private static func usedUpTitle(_ kind: Kind?) -> LocalizedStringResource {
    switch kind {
    case .lessons:
      LocalizedStringResource("You’ve used your free lessons", table: "Subscriptions")
    case .messages:
      LocalizedStringResource("You’ve used your messages", table: "Subscriptions")
    case .explanations:
      LocalizedStringResource("You’ve used your explanations", table: "Subscriptions")
    case .quickExplanations:
      LocalizedStringResource("You’ve used your quick explanations", table: "Subscriptions")
    case .mindMaps:
      LocalizedStringResource("You’ve used your mind maps", table: "Subscriptions")
    case .previews:
      LocalizedStringResource(
        "You’ve used your early lessons", table: "Subscriptions",
        comment:
          "Early lessons are a topic's lessons got ready before the plan reaches it, from a topic far ahead; not the cap on new lessons."
      )
    case .goals:
      LocalizedStringResource("You’ve started all the new goals you can", table: "Subscriptions")
    case .uploads:
      LocalizedStringResource("You’ve used your uploads", table: "Subscriptions")
    case .questions:
      LocalizedStringResource("You’ve used your questions", table: "Subscriptions")
    case .callTime:
      LocalizedStringResource("You’ve used your call time", table: "Subscriptions")
    case .runs:
      LocalizedStringResource("You’ve used your code runs", table: "Subscriptions")
    case nil:
      LocalizedStringResource("You’ve reached your limit", table: "Subscriptions")
    }
  }

  private static func todayTitle(_ kind: Kind?) -> LocalizedStringResource {
    switch kind {
    case .lessons:
      LocalizedStringResource(
        "No more new lessons today", table: "Subscriptions",
        comment: "The learner started all the new lessons they can today")
    case .messages:
      LocalizedStringResource(
        "No more messages today", table: "Subscriptions",
        comment: "The learner sent all the messages to their buddy they can today")
    case .explanations:
      LocalizedStringResource(
        "No more explanations today", table: "Subscriptions",
        comment: "The learner asked for all the answer explanations they can today")
    case .mindMaps:
      LocalizedStringResource(
        "No more new mind maps today", table: "Subscriptions",
        comment: "The learner made all the new mind maps they can today")
    case .previews:
      LocalizedStringResource(
        "No more early lessons today", table: "Subscriptions",
        comment:
          "Early lessons are a topic's lessons got ready before the plan reaches it, from a topic far ahead; not the cap on new lessons."
      )
    case .callTime:
      LocalizedStringResource(
        "No more calls today", table: "Subscriptions", comment: "The plan's call time is used")
    case .runs:
      LocalizedStringResource("No more code runs today", table: "Subscriptions")
    case .questions:
      LocalizedStringResource("No more questions today", table: "Subscriptions")
    case .uploads:
      LocalizedStringResource("No more material today", table: "Subscriptions")
    case .quickExplanations, .goals, nil:
      LocalizedStringResource(
        "You’ve reached today’s limit", table: "Subscriptions",
        comment: "The learner used today's AI checks, clips and similar")
    }
  }

  private static func guestTitle(_ kind: Kind?) -> LocalizedStringResource {
    switch kind {
    case .lessons:
      LocalizedStringResource(
        "Keep going with a free account", table: "Subscriptions",
        comment:
          "A guest took the lessons they can try without an account; an account lets them go on")
    case .mindMaps:
      LocalizedStringResource(
        "No more mind maps without an account", table: "Subscriptions",
        comment: "A guest made the mind maps they can try without an account")
    case .previews:
      LocalizedStringResource(
        "No more early lessons without an account", table: "Subscriptions",
        comment:
          "Early lessons are a topic's lessons got ready before the plan reaches it, from a topic far ahead; not the cap on new lessons."
      )
    case .callTime:
      LocalizedStringResource(
        "Calls need a free account", table: "Subscriptions", comment: "A guest can't call")
    default:
      LocalizedStringResource(
        "That’s all you can try without an account", table: "Subscriptions",
        comment: "A guest used what they can try without an account")
    }
  }

  private static func moreTomorrow(mentionSubscription: Bool) -> LocalizedStringResource {
    !mentionSubscription
      ? LocalizedStringResource(
        "More tomorrow.", table: "Subscriptions",
        comment: "Under a limit a subscriber reached: it comes back tomorrow")
      : LocalizedStringResource(
        "More tomorrow, or subscribe to keep going.", table: "Subscriptions",
        comment: "Under a limit a free learner reached: it comes back tomorrow")
  }

  /// A monthly cap's line: the day its next use comes back, by the learner's clock.
  static func moreOn(_ day: OpeningDay, mentionSubscription: Bool)
    -> LocalizedStringResource
  {
    switch day {
    case .open:
      return tryAgainNow
    case .today:
      return !mentionSubscription
        ? LocalizedStringResource(
          "More later today.", table: "Subscriptions",
          comment:
            "The line under the title of a notice that something the learner uses ran out, such as their messages to the study buddy or their free lessons: when more comes back."
        )
        : LocalizedStringResource(
          "More later today, or subscribe to keep going.", table: "Subscriptions",
          comment:
            "The line under the title of a notice that something the learner uses ran out, such as their messages to the study buddy or their free lessons: when more comes back."
        )
    case .tomorrow:
      return moreTomorrow(mentionSubscription: mentionSubscription)
    case .on(let date):
      return !mentionSubscription
        ? LocalizedStringResource(
          "More on \(date).", table: "Subscriptions",
          comment:
            "The line under the title of a notice that something the learner uses ran out, such as their messages to the study buddy or their free lessons: the day more comes back. {date} is a day and its month, such as \"November 22\" in English."
        )
        : LocalizedStringResource(
          "More on \(date), or subscribe to keep going.", table: "Subscriptions",
          comment:
            "The line under the title of a notice that something the learner uses ran out, such as their messages to the study buddy or their free lessons: the day more comes back. {date} is a day and its month, such as \"November 22\" in English."
        )
    }
  }

  /// When the gate's words next change: the learner's next midnight or the opening, whichever is
  /// first. Nothing once the lesson has opened.
  static func nextWake(availableAt: Date, now: Date, calendar: Calendar = .current) -> Date? {
    guard availableAt > now else {
      return nil
    }

    let midnight = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: now))
    return min(availableAt, midnight ?? availableAt)
  }

  /// Main's `toOpeningDay`: the day something opens, in the learner's own time zone, with no clock
  /// time, no count of days and no year, since a cap's day is never more than 30 days away.
  enum OpeningDay: Equatable {
    case open, today, tomorrow
    /// The day and its month in the learner's language, such as "November 22".
    case on(String)
  }

  static func openingDay(_ availableAt: Date, now: Date, calendar: Calendar) -> OpeningDay {
    guard availableAt > now else {
      return .open
    }

    let days =
      calendar.dateComponents(
        [.day], from: calendar.startOfDay(for: now), to: calendar.startOfDay(for: availableAt)
      ).day ?? 0

    switch days {
    case ...0: return .today
    case 1: return .tomorrow
    default:
      return .on(
        PlanDate.moment(availableAt, .sentence, year: .never, timeZone: calendar.timeZone))
    }
  }

  /// Main's `useMapLessonsWords`: a map writes its lessons first, so a free learner's map waits
  /// until all of them fit in the lessons left over the last 30 days, and one that needs more than
  /// that never fits. The learner may still have lessons left, so these never say they used them.
  func mapLessonsWords(now: Date = .now, calendar: Calendar = .current) -> LimitWords {
    switch self {
    case .usedUp(_, let availableAt):
      return Self.mapFitsWords(
        availableAt.map { Self.openingDay($0, now: now, calendar: calendar) })
    case .limitReached(_, .free):
      return LimitWords(
        title: LocalizedStringResource("This map needs a subscription", table: "Subscriptions"),
        line: LocalizedStringResource(
          "This chapter has more lessons than you get for free.", table: "Subscriptions",
          comment:
            "Under the title of a notice on a chapter's mind map: making the map needs every lesson of its chapter, and this chapter has more lessons than a free learner can start."
        ))
    case .limitReached, .slowDown, .signUpRequired:
      return words(.mindMaps, now: now, calendar: calendar)
    }
  }

  private static func mapFitsWords(_ day: OpeningDay?) -> LimitWords {
    let title = LocalizedStringResource(
      "Not enough free lessons for this map yet", table: "Subscriptions")

    switch day {
    case .open:
      return LimitWords(
        title: LocalizedStringResource("You can create this map now", table: "Subscriptions"))
    case nil:
      return LimitWords(title: title)
    case .today:
      return LimitWords(
        title: title,
        line: LocalizedStringResource(
          "You’ll have enough later today.", table: "Subscriptions",
          comment:
            "Under the title of a notice on a chapter's mind map: making the map writes its lessons first, and the free learner doesn't have enough free lessons left for all of them yet."
        ))
    case .tomorrow:
      return LimitWords(
        title: title,
        line: LocalizedStringResource(
          "You’ll have enough tomorrow.", table: "Subscriptions",
          comment:
            "Under the title of a notice on a chapter's mind map: making the map writes its lessons first, and the free learner doesn't have enough free lessons left for all of them yet."
        ))
    case .on(let date):
      return LimitWords(
        title: title,
        line: LocalizedStringResource(
          "You’ll have enough on \(date).", table: "Subscriptions",
          comment:
            "Under the title of a notice on a chapter's mind map: making the map writes its lessons first, and the free learner doesn't have enough free lessons left for all of them yet. {date} is a day and its month, such as \"November 22\" in English."
        ))
    }
  }

}

/// Draws a limit at each whole second of a short break, so its wait counts down, and any other at
/// the opening clock.
struct LimitClock<Content: View>: View {
  let limit: HelpLimit?
  @ViewBuilder let content: (Date) -> Content

  var body: some View {
    if let end = limit?.breakEnd, end > .now {
      TimelineView(BreakSeconds(end: end)) { context in
        content(context.date)
      }
    } else {
      OpeningClock(availableAt: limit?.availableAt, content: content)
    }
  }
}

/// The whole seconds of a short break, made one at a time as the timeline asks for them: the first
/// at or before the timeline starts, the last at `end`.
struct BreakSeconds: TimelineSchedule {
  let end: Date

  func entries(from start: Date, mode: TimelineScheduleMode) -> AnyIterator<Date> {
    var next = end.addingTimeInterval(-max(end.timeIntervalSince(start), 0).rounded(.up))

    return AnyIterator {
      guard next <= end else {
        return nil
      }

      defer { next.addTimeInterval(1) }
      return next
    }
  }
}

/// Main's `useOpeningDay`: the time a monthly cap's opening is read at. It moves at the learner's
/// midnight (its day changes), when the instant passes and when the app comes back to the front, so
/// a gate left open never promises a day that has gone.
struct OpeningClock<Content: View>: View {
  @Environment(\.scenePhase) private var scenePhase
  @State private var alarm = OpeningAlarm()

  let availableAt: Date?
  @ViewBuilder let content: (Date) -> Content

  var body: some View {
    content(alarm.now(waking: availableAt))
  }
}

/// The clock's wake, kept apart from what it draws: a bar that takes its buttons apart draws nothing
/// for a gate that hides its action, and a timer on that content would never start.
@MainActor @Observable
final class OpeningAlarm {
  private var rang = 0
  @ObservationIgnored private var wake: Date?
  @ObservationIgnored private var ringing: Task<Void, Never>?

  /// The time to read the gate at, ringing again at the learner's next midnight or the opening.
  func now(waking availableAt: Date?) -> Date {
    _ = rang
    let now = Date.now
    let next = availableAt.flatMap { HelpLimit.nextWake(availableAt: $0, now: now) }

    if next != wake {
      wake = next
      ringing?.cancel()
      ringing = next.map { next in
        Task { [weak self] in
          try? await Task.sleep(for: .seconds(next.timeIntervalSinceNow), tolerance: .seconds(1))

          if !Task.isCancelled, let self {
            wake = nil
            rang += 1
          }
        }
      }
    }

    return now
  }

  isolated deinit {
    ringing?.cancel()
  }
}
