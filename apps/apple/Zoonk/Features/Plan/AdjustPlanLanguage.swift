import SwiftUI

/// What the plan's editor opens over itself to pick from a long list.
enum GoalPicker: Identifiable {
  /// A language goal's country, such as Spanish (Mexico).
  case language
  /// The country a goal's content is about.
  case country

  var id: Self { self }
}

/// Main's `PlanLanguage`, the alphabet beside it and `PlanCountry`. They're the goal's, not the
/// plan's: each saves at once and leaves the lessons the plan has.
struct AdjustPlanLanguageSections: View {
  let goal: LearnerGoal
  let open: (GoalPicker) -> Void
  /// The alphabet being saved, shown picked until it's saved.
  let savingScript: ReadingScript?
  let pickScript: (ReadingScript, _ language: String) -> Void

  var body: some View {
    if let variety = goal.variety {
      Section {
        pickerRow(Text(variety.name)) { open(.language) }
      } header: {
        SectionTitle(
          Text("Language", tableName: "Plan", comment: "Setting: the language a goal learns"))
      }
    }

    if let scripts = goal.scripts {
      Section {
        ReadingScriptRows(scripts: scripts, saving: savingScript) { script in
          pickScript(script, scripts.language)
        }
      } header: {
        SectionTitle(ReadingScriptRows.title)
      }
    }

    if let country = goal.contentCountry, country.editable {
      Section {
        pickerRow(Text(country.name)) { open(.country) }
      } header: {
        SectionTitle(
          Text(
            "Country", tableName: "Plan",
            comment:
              "Setting: the country a goal's lessons and examples are about, such as Portugal"
          ))
      } footer: {
        if let variety = country.lessonVariety {
          Text(lessonLanguageLine(variety))
        }
      }
    }
  }

  private func pickerRow(_ value: Text, open: @escaping () -> Void) -> some View {
    Button(action: open) {
      value
        .frame(maxWidth: .infinity, alignment: .leading)
        .disclosureChevron()
    }
    .tint(.primary)
  }
}

/// The pickers `AdjustPlanLanguageSections` opens, presented by the editor so a row scrolled away
/// keeps its sheet.
struct GoalPickerSheet: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let picker: GoalPicker
  let goal: LearnerGoal

  var body: some View {
    switch picker {
    case .language:
      if let variety = goal.variety {
        LanguageVarietySheet(variety: variety) { region in
          await learner.setTargetRegion(region, goalID: goal.id)
        }
      }
    case .country:
      if let country = goal.contentCountry {
        CountryPickerSheet(
          title: Text(
            "Country", tableName: "Plan",
            comment:
              "Title of the sheet that picks a language goal's country, such as Argentina; the row that opens it says Language"
          ),
          language: goal.language,
          suggested: goal.suggestedCountries,
          selected: country.code,
          confirmsRebuild: true
        ) { choice in
          await learner.setContentCountry(choice.code, goalID: goal.id)
        }
      }
    }
  }
}
