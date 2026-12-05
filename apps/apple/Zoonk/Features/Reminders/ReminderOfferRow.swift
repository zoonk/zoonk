import SwiftUI

/// Where the offer after a finished lesson stands. It's kept above the panes, so folding or
/// resizing never loses the time the learner picked or what they answered.
struct ReminderOfferState: Equatable {
  enum Step: Equatable {
    case asking
    /// The system blocks Zoonk's notifications.
    case denied
    case pushOn
    case emailOn
    case dismissed
  }

  /// The learner answers only once the server has marked the offer shown.
  enum Claim: Equatable {
    case unseen
    case claiming
    case claimed
  }

  var time: String
  let timeZone: String
  var step = Step.asking
  var claim = Claim.unseen
  var isSaving = false
  var failed = false
}

/// Main's `ReminderRow`: the study reminder as one row where the day ends, with its time and a
/// switch. It's answered once the offer is claimed, and gone if the claim is refused.
struct ReminderOfferRow: View {
  @Binding var offer: ReminderOfferState

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.scenePhase) private var scenePhase
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PushNotifications.self) private var notifications
  @Environment(StudyRemindersStore.self) private var reminders

  private var isOn: Bool { offer.step == .pushOn || offer.step == .emailOn }
  private var isAnswerable: Bool { offer.claim == .claimed && !offer.isSaving }

  var body: some View {
    if offer.step != .dismissed {
      VStack(alignment: .leading, spacing: 12) {
        row

        if offer.step == .denied {
          NotificationsOffNotice {
            if learner.summary.value?.identity.isAnonymous == false {
              BusyButton(isBusy: offer.isSaving, icon: .send) {
                save(on: .emailOn) { await reminders.turnOnEmail(at: offer.time) ? .on : .failed }
              } label: {
                Text(
                  "Email me instead", tableName: "Reminders",
                  comment: "Turns on email reminders when the system blocks notifications")
              }
              .buttonStyle(.ghost)
            }
          }
        }

        if offer.failed {
          FailureLine(
            message: LocalizedStringResource(
              "That didn't save. Try again.", table: "Reminders"))
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .task {
        claim()
      }
      .onChange(of: scenePhase) { _, phase in
        recheckPermission(phase)
      }
    }
  }

  private var row: some View {
    Group {
      // At accessibility sizes the time and the switch get a line of their own under the words.
      if dynamicTypeSize.isAccessibilitySize {
        VStack(alignment: .leading, spacing: 8) {
          words

          HStack {
            timePicker
            Spacer()
            toggle
          }
        }
      } else {
        HStack(spacing: 12) {
          words
          timePicker
          toggle
        }
      }
    }
    .disabled(!isAnswerable)
    .padding(.vertical, 12)
    .overlay(alignment: .top) { Divider() }
    .overlay(alignment: .bottom) { Divider() }
  }

  private var words: some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      Image(systemName: "bell")
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)

      VStack(alignment: .leading, spacing: 2) {
        Text("Remind me", tableName: "Reminders", comment: "Turns study reminders on")
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))

        detail
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  private var timePicker: some View {
    DatePicker(selection: timeBinding, displayedComponents: .hourAndMinute) {
      Text("Reminder time", tableName: "Reminders", comment: "The time study reminders go out")
    }
    .labelsHidden()
    .environment(\.timeZone, .gmt)
    .fixedSize()
  }

  private var toggle: some View {
    Toggle(isOn: switchBinding) {
      Text("Remind me", tableName: "Reminders", comment: "Turns study reminders on")
    }
    .labelsHidden()
    .tint(.success)
    .fixedSize()
  }

  /// How the reminder comes and on which days, or the zone it goes by when it isn't this phone's.
  private var detail: Text {
    if let zone = ReminderTime.zoneName(offer.timeZone) {
      return Text(zone)
    }

    return offer.step == .emailOn
      ? Text(
        "By email, on your study days", tableName: "Reminders",
        comment: "Under “Remind me”: how the study reminder arrives and on which days.")
      : Text(
        "As a notification, on your study days", tableName: "Reminders",
        comment: "Under “Remind me”: how the study reminder arrives and on which days.")
  }

  private var timeBinding: Binding<Date> {
    Binding(
      get: { ReminderTime.date(offer.time) },
      set: { date in
        offer.time = ReminderTime.string(date)

        if isOn {
          let step = offer.step
          save(on: step) {
            await reminders.change(StudyReminderChange(time: offer.time)) ? .on : .failed
          }
        }
      })
  }

  private var switchBinding: Binding<Bool> {
    Binding(
      get: { isOn },
      set: { on in
        if on {
          save(on: .pushOn) { await reminders.turnOnPush(at: offer.time) }
        } else {
          let change =
            offer.step == .emailOn
            ? StudyReminderChange(emailOn: false) : StudyReminderChange(pushOn: false)
          save(on: .asking) { await reminders.change(change) ? .on : .failed }
        }
      })
  }

  private func save(on success: ReminderOfferState.Step, _ setUp: @escaping () async -> PushSetup) {
    offer.isSaving = true
    offer.failed = false

    Task {
      let result = await setUp()
      offer.isSaving = false

      switch result {
      case .on:
        offer.step = success
      case .denied:
        offer.step = .denied
      case .failed:
        offer.failed = true
      }
    }
  }

  /// When Tomorrow first shows: unclaimed, the row goes away, so an answer is never lost and the
  /// offer never repeats.
  private func claim() {
    guard offer.claim == .unseen else {
      return
    }

    offer.claim = .claiming

    Task {
      if await reminders.claimOffer() {
        offer.claim = .claimed
      } else {
        offer.step = .dismissed
      }
    }
  }

  /// Back from Settings with notifications allowed, the yes the learner already gave goes through.
  private func recheckPermission(_ phase: ScenePhase) {
    guard phase == .active, offer.step == .denied, !offer.isSaving else {
      return
    }

    Task {
      if await notifications.isAuthorized() {
        save(on: .pushOn) { await reminders.turnOnPush(at: offer.time) }
      }
    }
  }
}
