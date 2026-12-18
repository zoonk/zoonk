import SwiftUI

/// Light, dark and reduced motion follow the device, so there's no theme picker. A visitor gets only
/// the app language, as on main.
struct PreferencesView: View {
  @Environment(\.openURL) private var openURL
  @Environment(SessionStore.self) private var session
  @Environment(SettingsStore.self) private var settings
  @State private var isEditingBuddy = false
  /// One per control, so a later change to one never hides another's failure: false when it didn't
  /// save, while the learner is on the page.
  @State private var buddySave = VisitRequest<Bool>()
  @State private var homeSave = VisitRequest<Bool>()
  @State private var soundsSave = VisitRequest<Bool>()
  @State private var isPickingHome = false

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(
          LocalizedStringResource(
            "Preferences", table: "Account",
            comment:
              "[app-settings] A page inside Settings for the buddy, sounds and app language: use a word other than “Settings”."
          ))
      }

      if let preferences = settings.preferences.value {
        Section {
          BuddyCard(preferences: preferences) {
            isEditingBuddy = true
          }
          .layoutBlock(.card)
        }
      }

      Section {
        if let preferences = settings.preferences.value {
          SettingToggle(
            isOn: soundsBinding(preferences),
            title: Text("Sounds", tableName: "Settings", comment: "Switch for the lessons' sounds"),
            systemImage: "speaker.wave.2")
        }

        Button {
          if let url = URL(string: UIApplication.openSettingsURLString) {
            openURL(url)
          }
        } label: {
          ListRow(
            Text(
              "App language", tableName: "Settings",
              comment: "Row opening the language the app shows")
          ) {
            RowSymbol("character.bubble")
          } trailing: {
            Text(appLanguageName)
              .typeStyle(.meta)
          }
          .disclosureChevron()
        }
        .foregroundStyle(.primary)

        if let preferences = settings.preferences.value {
          Button {
            isPickingHome = true
          } label: {
            ListRow(
              Text(
                "Where you live", tableName: "Settings")
            ) {
              RowSymbol("mappin.and.ellipse")
            } trailing: {
              homeCountryName(preferences)
                .typeStyle(.meta)
                .multilineTextAlignment(.trailing)
            }
            .disclosureChevron()
          }
          .foregroundStyle(.primary)
        }
      }

      if [buddySave, homeSave, soundsSave].contains(where: { $0.outcome == false }) {
        SettingsSaveError()
      }
    }
    .barTitleAfterHero(
      String(
        localized: "Preferences", table: "Account",
        comment: "[app-settings] Title of the Preferences page")
    )
    .overlay {
      if !session.state.isSignedOut {
        SettingsLoadingState(state: settings.preferences.state) {
          Task {
            await settings.preferences.refresh()
          }
        }
      }
    }
    .loads(settings.preferences)
    .onDisappear {
      buddySave.leave()
      homeSave.leave()
      soundsSave.leave()
    }
    .sheet(isPresented: $isPickingHome) {
      if let preferences = settings.preferences.value {
        CountryPickerSheet(
          title: Text(
            "Where you live", tableName: "Settings",
            comment: "Row with the country the learner lives in, which they tell us"),
          language: OnboardingAPI.language,
          suggested: preferences.suggestedCountries,
          selected: preferences.homeCountry?.code
        ) { choice in
          // Nothing rebuilds, so it closes at once; a failed save shows on the page.
          save(.homeCountry(choice), in: homeSave)

          return true
        }
        .zoonkSheet()
      }
    }
    .sheet(isPresented: $isEditingBuddy) {
      if let preferences = settings.preferences.value {
        BuddyEditor(choice: preferences.buddy, availableGlasses: preferences.availableGlasses) {
          choice in
          save(.buddy(choice), in: buddySave)
        }
        .zoonkSheet()
      }
    }
  }

  private func homeCountryName(_ preferences: LearningPreferences) -> Text {
    preferences.homeCountry.map { Text($0.name) }
      ?? Text(
        "Not set", tableName: "Settings",
        comment: "Where the learner lives, when they haven't said")
  }

  private func soundsBinding(_ preferences: LearningPreferences) -> Binding<Bool> {
    Binding(
      get: { preferences.soundsEnabled },
      set: { enabled in
        save(.soundsEnabled(enabled), in: soundsSave)
      })
  }

  private func save(_ update: PreferencesUpdate, in request: VisitRequest<Bool>) {
    request.run { [settings] in await settings.updatePreferences(update) }
  }
}

/// Main's `BuddySettings` card: the buddy's face and name, and the button that opens its editor.
private struct BuddyCard: View {
  let preferences: LearningPreferences
  let edit: () -> Void

  @Environment(\.stacksContent) private var isStacked
  @ScaledMetric(relativeTo: .title) private var faceSize = 48.0

  var body: some View {
    AccessibilityStack(spacing: 16) {
      BuddyFace(kind: preferences.buddy.kind, glasses: preferences.buddy.glasses)
        .frame(width: faceSize, height: faceSize)

      VStack(alignment: .leading, spacing: 2) {
        Text("Your buddy", tableName: "Settings", comment: "Preferences: over the buddy's name")
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)

        Text(preferences.buddy.displayName)
          .typeStyle(.rowTitle.weight(.semibold))
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .accessibilityElement(children: .combine)

      Button(action: edit) {
        if preferences.buddyPicked {
          Text("Change", tableName: "Settings", comment: "Opens the buddy editor")
        } else {
          Text(
            "Choose your buddy", tableName: "Settings")
        }
      }
      .buttonStyle(.outline)
      .buttonSizing(isStacked ? .flexible : .automatic)
      .controlSize(isStacked ? .regular : .small)
      .fixedSize(horizontal: false, vertical: isStacked)
    }
    .padding(.vertical, 8)
  }
}

struct SettingsSaveError: View {
  var body: some View {
    Section {
      FailureLine(
        message: LocalizedStringResource(
          "That didn’t save. Try again.", table: "Settings"),
        systemImage: "exclamationmark.circle")
    }
  }
}

struct SettingsLoadingState<Value: Equatable & Sendable>: View {
  let state: LoadState<Value>
  let retry: () -> Void

  var body: some View {
    switch state {
    case .idle, .loading:
      ProgressView()
    case .failed:
      StateMessage {
        Label {
          Text(
            "Couldn’t load this page", tableName: "Settings",
            comment: "Title shown when a settings page couldn't load")
        } icon: {
          Image(systemName: "wifi.exclamationmark")
        }
      } description: {
        Text(
          "Check your connection and try again.", tableName: "Settings")
      } actions: {
        Button(action: retry) {
          Text("Try again", tableName: "Settings", comment: "Retries loading a settings page")
        }
        .buttonStyle(.mainAction)
      }
    case .loaded, .empty:
      EmptyView()
    }
  }
}

/// The language the app shows, which the device chooses.
var appLanguageName: String {
  appLanguageLabel(Bundle.main.preferredLocalizations.first ?? "en")
}

/// Main's `LOCALE_LABELS`: a language whose words are one country's names it. Fixed, since the
/// system calls `en-US` "English (United States)".
func appLanguageLabel(_ identifier: String) -> String {
  switch String(identifier.prefix(2)) {
  case "en": "English (US)"
  case "es": "Español (México)"
  case "pt": "Português (Brasil)"
  default: nativeLanguageName(identifier)
  }
}

func nativeLanguageName(_ identifier: String) -> String {
  Locale(identifier: identifier).languageTitle(identifier)
}
