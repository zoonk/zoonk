import SwiftUI

/// Main's Settings > Reminders: the time, then each channel, then where study days come from.
struct RemindersView: View {
  @Environment(\.scenePhase) private var scenePhase
  @Environment(StudyRemindersStore.self) private var reminders
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PlanStore.self) private var plans

  let createAccount: () -> Void

  /// Read from the system each time the app comes back, since it changes in Settings.
  @State private var notificationsOff = false
  /// One per control, so a later change to one never hides the other's failure: false when it
  /// didn't save, while the learner is on the page.
  @State private var timeSave = VisitRequest<Bool>()
  @State private var emailSave = VisitRequest<Bool>()
  /// Denied when turning push on here just met blocked notifications; nil when no setup ran and the
  /// plain change saved.
  @State private var pushSetup = VisitRequest<PushSetup>()
  @State private var isAdjustingDays = false

  private var shownGoalID: String? { learner.summary.value?.shownGoal?.id }

  /// The shown plan's minutes for each weekday, Sunday first; nil without a plan.
  private var studyDays: [Int]? {
    shownGoalID.flatMap { plans.plan(goalId: $0).value?.plan.schedule.weekdayMinutes }
  }

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(
          Text(
            "Reminders", tableName: "Reminders", comment: "Title of the reminders settings page"))
      }

      if let reminder = reminders.reminder.value {
        Section {
          emailRow(reminder)
          pushRows(reminder)
        }

        let isOff = !(reminder.emailOn || reminder.pushOn)

        Section {
          VStack(alignment: .leading, spacing: 20) {
            ReminderTimeReadout(
              time: timeBinding(reminder), zone: ReminderTime.zoneName(reminder.timeZone))

            if let studyDays {
              StudyDayMarks(weekdayMinutes: studyDays) {
                isAdjustingDays = true
              }
            }
          }
          .disabled(isOff)
          .opacity(isOff ? 0.4 : 1)
          .listRowBackground(Color.clear)
        }

        if reminder.quiet {
          Section {
            Label {
              Text(
                "Paused while you're away. Studying turns them back on.", tableName: "Reminders")
            } icon: {
              Image(systemName: "moon.zzz")
            }
            .foregroundStyle(.mutedForeground)
          }
        }
      }

      if timeSave.outcome == false || emailSave.outcome == false || pushSetup.outcome == .failed {
        SettingsSaveError()
      }
    }
    .barTitleAfterHero(
      String(
        localized: "Reminders", table: "Reminders",
        comment: "Title of the reminders settings page")
    )
    .overlay {
      SettingsLoadingState(state: reminders.reminder.state) {
        Task {
          await reminders.reminder.refresh()
        }
      }
    }
    .loads(reminders.reminder)
    .modifier(LoadsShownPlan(goalID: shownGoalID))
    .sheet(isPresented: $isAdjustingDays) {
      if let shownGoalID {
        TodayAdjustPlanSheet(goalID: shownGoalID, section: .days)
      }
    }
    .task(id: scenePhase) {
      if scenePhase == .active {
        notificationsOff = await reminders.notificationsDenied()
      }
    }
    .onDisappear {
      emailSave.leave()
      pushSetup.leave()
      timeSave.leave()
    }
  }

  @ViewBuilder
  private func emailRow(_ reminder: StudyReminder) -> some View {
    if let address = reminder.emailAddress {
      SettingToggle(
        isOn: Binding(
          get: { reminder.emailOn },
          set: { on in save(StudyReminderChange(emailOn: on), in: emailSave) }),
        title: Text("Email reminders", tableName: "Reminders"),
        description: Text(verbatim: address))
    } else {
      Button(action: createAccount) {
        ListRow(
          Text("Email reminders", tableName: "Reminders"),
          description: Text(
            "Create an account to get email reminders", tableName: "Reminders")
        )
        .disclosureChevron()
      }
      .foregroundStyle(.primary)
    }
  }

  @ViewBuilder
  private func pushRows(_ reminder: StudyReminder) -> some View {
    let isThisPhone = reminders.isThisPhone(reminder)

    SettingToggle(
      isOn: Binding(
        get: { reminder.pushOn },
        set: { on in
          setUpPush { [reminders] in await reminders.setPush(on, in: reminder) }
        }),
      title: Text(
        "Push notifications", tableName: "Reminders", comment: "Switch for push reminders"),
      description: reminder.phone.map { phone in
        isThisPhone
          ? Text(
            "\(phone.label)\u{00A0}· This device", tableName: "Reminders",
            comment: "The phone push reminders go to, as in “iPhone · This device”")
          : Text(verbatim: phone.label)
      }
    )
    .disabled(pushSetup.isRunning)

    if reminder.phone != nil, !isThisPhone {
      BusyButton(isBusy: pushSetup.isRunning, icon: .notify) {
        setUpPush { [reminders] in await reminders.useThisPhone() }
      } label: {
        Text(
          "Use this device", tableName: "Reminders",
          comment: "Sends push reminders to this device instead of the one chosen before")
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    }

    // A learner who chose email, or never wanted push, isn't nudged to turn it back on.
    if notificationsOff, pushSetup.outcome == .denied || (reminder.pushOn && isThisPhone) {
      NotificationsOffNotice()
    }
  }

  private func setUpPush(_ setUp: @escaping @MainActor () async -> PushSetup?) {
    pushSetup.run(setUp) { result in
      if result == .denied {
        notificationsOff = true
      }
    }
  }

  private func save(_ change: StudyReminderChange, in request: VisitRequest<Bool>) {
    request.run { [reminders] in await reminders.change(change) }
  }

  private func timeBinding(_ reminder: StudyReminder) -> Binding<Date> {
    Binding(
      get: { ReminderTime.date(reminder.time) },
      set: { date in
        save(StudyReminderChange(time: ReminderTime.string(date)), in: timeSave)
      })
  }
}

/// Loads the shown goal's plan, for its study days.
private struct LoadsShownPlan: ViewModifier {
  @Environment(PlanStore.self) private var plans
  let goalID: String?

  func body(content: Content) -> some View {
    if let goalID {
      content.loads(plans.plan(goalId: goalID), refreshable: false)
    } else {
      content
    }
  }
}

/// Main's `ReminderTimeReadout`: the time a reminder goes out, large, and Change, which opens the
/// system's time picker. Another time zone than the device's is named under it.
private struct ReminderTimeReadout: View {
  @Binding var time: Date
  let zone: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      HStack(alignment: .lastTextBaseline, spacing: 16) {
        BigQuantity(ReminderTime.formatted(ReminderTime.string(time)))
          .typeStyle(
            TypeStyle(
              size: 56, relativeTo: .largeTitle, weight: .semibold, tracking: -0.04,
              isTabular: true)
          )
          .lineLimit(1)
          .minimumScaleFactor(0.6)
          .accessibilityHidden(true)

        Spacer(minLength: 0)

        Label {
          Text(
            "Change", tableName: "Reminders",
            comment: "Opens the times to pick when the study reminder goes out")
        } icon: {
          Image(systemName: "clock")
        }
        .labelStyle(.titleAndIcon)
        .typeStyle(.smallButton)
        .padding(.horizontal, 14)
        .frame(minHeight: 44)
        .overlay {
          RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)
            .strokeBorder(Color.border)
        }
        .accessibilityHidden(true)
        .overlay {
          // The system's picker lies over Change, so a tap there opens it.
          DatePicker(selection: $time, displayedComponents: .hourAndMinute) {
            Text(
              "Time", tableName: "Reminders",
              comment: "The time of day a study reminder goes out, not an amount of time")
          }
          .labelsHidden()
          .environment(\.timeZone, .gmt)
          .opacity(0.02)
          .accessibilityLabel(
            Text(
              "Time", tableName: "Reminders",
              comment: "The time of day a study reminder goes out, not an amount of time"))
        }
      }

      if let zone {
        Text(verbatim: zone)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }
    }
  }
}

/// Main's `StudyDayMarks`: the week from Monday as seven marks, a study day filled and a rest day
/// dashed. They're the plan's days, so the row opens the plan's day settings.
private struct StudyDayMarks: View {
  /// Sunday first.
  let weekdayMinutes: [Int]
  let change: () -> Void

  @ScaledMetric(relativeTo: .body) private var mark = 40.0

  private let fromMonday = [1, 2, 3, 4, 5, 6, 0]

  var body: some View {
    let calendar = Self.calendar

    Button(action: change) {
      VStack(alignment: .leading, spacing: 8) {
        Text(
          "Study days", tableName: "Reminders",
          comment:
            "Small label over the seven weekday marks on Reminders: the days the learner's plan has them study."
        )
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)

        HStack(spacing: 4) {
          ForEach(fromMonday, id: \.self) { weekday in
            let isStudy = weekdayMinutes.indices.contains(weekday) && weekdayMinutes[weekday] > 0

            Text(verbatim: calendar.veryShortStandaloneWeekdaySymbols[weekday])
              .typeStyle(.meta.monospaced())
              .foregroundStyle(isStudy ? Color(.background) : Color.mutedForeground)
              .frame(width: mark, height: mark)
              .background {
                if isStudy {
                  Circle().fill(Color(.foreground))
                } else {
                  Circle().strokeBorder(
                    Color.faint, style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
                }
              }
              .frame(maxWidth: .infinity)
          }
        }
      }
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        "Study days: \(studied(calendar)). Change them in your plan", tableName: "Reminders",
        comment:
          "Names the row of study day marks on Reminders, which opens the plan to change them, such as “Study days: Monday, Tuesday. Change them in your plan”."
      )
    )
    .accessibilityAddTraits(.isButton)
  }

  private func studied(_ calendar: Calendar) -> String {
    fromMonday
      .filter { weekdayMinutes.indices.contains($0) && weekdayMinutes[$0] > 0 }
      .map { calendar.standaloneWeekdaySymbols[$0] }
      .formatted(.list(type: .and, width: .narrow))
  }

  private static var calendar: Calendar {
    var calendar = Calendar(identifier: .gregorian)
    calendar.locale = .appLanguage
    return calendar
  }
}

/// The system blocks Zoonk's notifications, which only its Settings page turns back on.
struct NotificationsOffNotice<Actions: View>: View {
  @Environment(\.openURL) private var openURL

  @ViewBuilder var actions: Actions

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Label {
        Text(
          "Notifications are off for Zoonk.", tableName: "Reminders",
          comment: "The system blocks the app's notifications, so push reminders can't show")
      } icon: {
        Image(systemName: "bell.slash")
      }
      .foregroundStyle(.mutedForeground)

      ViewThatFits(in: .horizontal) {
        HStack(spacing: 8) {
          buttons
        }

        VStack(alignment: .leading, spacing: 8) {
          buttons
        }
      }
      .controlSize(.small)
    }
  }

  @ViewBuilder
  private var buttons: some View {
    Button {
      if let url = URL(string: UIApplication.openNotificationSettingsURLString) {
        openURL(url)
      }
    } label: {
      Text(
        "Open Settings", tableName: "Reminders",
        comment: "Opens the system's notification settings for the app")
    }
    .buttonStyle(.outline)

    actions
  }
}

extension NotificationsOffNotice where Actions == EmptyView {
  init() {
    actions = EmptyView()
  }
}
