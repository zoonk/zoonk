import SwiftUI

/// Everyone shares usage data or not; only an account has data to download or delete.
struct PrivacyView: View {
  @Environment(BrandsStore.self) private var brands
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SettingsStore.self) private var settings
  /// Says the switch's change didn't save, while the learner is on the page.
  @State private var saving = VisitRequest<Bool>()

  /// Nil for a guest, who has no account to delete.
  let deleteAccount: (() -> Void)?

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(
          LocalizedStringResource(
            "Privacy", table: "Settings", comment: "[privacy-settings] Title of the Privacy page"))
      }

      Section {
        SettingToggle(
          isOn: usageDataBinding,
          title: Text(
            "Share usage data", tableName: "Settings"),
          description: Text(
            "Shows us how you use Zoonk, so we can improve it", tableName: "Settings"))
      }

      SharedCompanies()

      if let deleteAccount {
        BlockedPeopleSection()
        Section {
          DataExportRow(
            title: String(localized: "A copy of your data", table: "Account"),
            filename: "zoonk-data"
          ) {
            await settings.exportAccountData()
          }

          Button(role: .destructive, action: deleteAccount) {
            Text("Delete account", tableName: "Account")
              .typeStyle(.rowTitle)
          }
          .foregroundStyle(.destructiveText)
        } header: {
          SectionTitle(
            Text(
              "Your data", tableName: "Settings",
              comment: "Privacy section with the data download and account deletion"))
        }
      }

      if saving.outcome == false {
        SettingsSaveError()
      }
    }
    .barTitleAfterHero(
      String(
        localized: "Privacy", table: "Settings",
        comment: "[privacy-settings] Title of the Privacy page")
    )
    // The switch saves through the preferences it belongs to.
    .loads(settings.preferences, brands.sharing)
    .onDisappear { saving.leave() }
  }

  private var usageDataBinding: Binding<Bool> {
    Binding(
      get: { learner.summary.value?.analytics.usageDataSharing == true },
      set: { shares in
        learner.showUsageDataSharing(shares)

        saving.run { [settings] in await settings.updatePreferences(.shareUsageData(shares)) }
      })
  }
}
