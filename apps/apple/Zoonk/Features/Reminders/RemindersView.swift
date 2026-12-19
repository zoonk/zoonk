import SwiftUI

/// Main's Settings > Reminders: each channel, then the time a reminder goes out every day.
struct RemindersView: View {
  @Environment(\.scenePhase) private var scenePhase
  @Environment(StudyRemindersStore.self) private var reminders

  let createAccount: () -> Void

  /// Read from the system each time the app comes back, since it changes in Settings.
  @State private var notificationsOff = false
  /// One per control, so a later change to one never hides the other's failure: false when it
  /// didn't save, while the learner is on the page.
  @State private var timeSave = VisitRequest<Bool>()
  @State private var emailSave = VisitRequest<Bool>()
  @State private var newsletterSave = VisitRequest<Bool>()
  /// Denied when turning push on here just met blocked notifications; nil when no setup ran and the
  /// plain change saved.
  @State private var pushSetup = VisitRequest<PushSetup>()

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(
          LocalizedStringResource(
            "Reminders", table: "Reminders", comment: "Title of the reminders settings page"))
      }

      if case .loaded(let reminder) = pageState {
        Section {
          emailRow(reminder)
          pushRows(reminder)
        }

        Section {
          // Nothing is sent to a guest who chose no phone yet, so no clock needs naming.
          ReminderTimeReadout(
            time: timeBinding(reminder),
            zone: reminder.emailAddress != nil || reminder.phone != nil
              ? ReminderTime.zoneName(reminder.timeZone) : nil,
            canChange: reminder.emailOn || reminder.pushOn
          )
          .layoutBlock(.readout)
          .listBlock()
        }

        if reminder.quiet {
          Section {
            Label {
              Text(
                "Paused while you’re away. Studying turns them back on.", tableName: "Reminders")
            } icon: {
              Image(systemName: "pause")
            }
            .foregroundStyle(.mutedForeground)
            .frame(maxWidth: .infinity, alignment: .leading)
            .noticeCard()
            .listBlock()
          }
        }

        if let subscribed = reminders.newsletter.value {
          Section {
            SettingToggle(
              isOn: Binding(
                get: { subscribed },
                set: { on in
                  newsletterSave.run { [reminders] in await reminders.setNewsletter(on) }
                }),
              title: Text(
                "News and offers", tableName: "Reminders",
                comment:
                  "A switch on the Reminders page: Zoonk's newsletter, emailed to the address shown under it."
              ),
              description: reminder.emailAddress.map { Text(verbatim: $0) })
          }
        }
      }

      if timeSave.outcome == false || emailSave.outcome == false || newsletterSave.outcome == false
        || pushSetup.outcome == .failed
      {
        SettingsSaveError()
      }
    }
    .barTitleAfterHero(
      String(
        localized: "Reminders", table: "Reminders",
        comment: "Title of the reminders settings page")
    )
    .overlay {
      SettingsLoadingState(state: pageState) {
        Task {
          async let reminder: Void = reminders.reminder.refresh()
          async let newsletter: Void = reminders.newsletter.refresh()
          _ = await (reminder, newsletter)
        }
      }
    }
    .loads(reminders.reminder, reminders.newsletter, retriesAFailure: true)
    .task(id: scenePhase) {
      if scenePhase == .active {
        notificationsOff = await reminders.notificationsDenied()
      }
    }
    .onDisappear {
      emailSave.leave()
      newsletterSave.leave()
      pushSetup.leave()
      timeSave.leave()
    }
  }

  /// The newsletter's switch comes with the page, never after it; only a guest's or an unverified
  /// account's empty answer leaves it out.
  private var pageState: LoadState<StudyReminder> {
    guard case .loaded = reminders.reminder.state else {
      return reminders.reminder.state
    }

    switch reminders.newsletter.state {
    case .idle, .loading: return .loading
    case .failed(let error): return .failed(error)
    case .loaded, .empty: return reminders.reminder.state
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

/// Main's `ReminderTimeReadout`: the time a reminder goes out, large, and Change, which opens the
/// system's time picker. Under it, how often, and another time zone than the device's.
private struct ReminderTimeReadout: View {
  @Binding var time: Date
  let zone: String?
  let canChange: Bool

  private var everyDay: String {
    String(
      localized: "Every day", table: "Reminders",
      comment: "Under the time a study reminder goes out: how often it does.")
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      HStack(alignment: .lastTextBaseline, spacing: 16) {
        BigQuantity(
          ReminderTime.formatted(ReminderTime.string(time)),
          color: canChange ? Color(.foreground) : .mutedForeground
        )
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .accessibilityHidden(canChange)

        Spacer(minLength: 0)

        if canChange {
          let change = String(
            localized: "Change", table: "Reminders",
            comment: "Opens the times to pick when the study reminder goes out")
          Label {
            Text(verbatim: change)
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
            let timeLabel = String(
              localized: "Time", table: "Reminders",
              comment: "The time of day a study reminder goes out, not an amount of time")
            DatePicker(selection: $time, displayedComponents: .hourAndMinute) {
              Text(verbatim: timeLabel)
            }
            .labelsHidden()
            .environment(\.timeZone, .gmt)
            .opacity(0.02)
            .accessibilityLabel(Text(verbatim: [change, timeLabel].joinedFacts()))
            .accessibilityInputLabels([Text(verbatim: change), Text(verbatim: timeLabel)])
          }
        }
      }

      Text(verbatim: [everyDay, zone].compactMap(\.self).joinedFacts())
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)
    }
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
        comment: "[system-settings] Opens the system's notification settings for the app")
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
