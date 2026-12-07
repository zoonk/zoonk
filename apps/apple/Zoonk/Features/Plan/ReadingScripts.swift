import SwiftUI

typealias ReadingScript = Components.Schemas.ReadingScript

/// A language read in more than one script, as Serbian is in Cyrillic and Latin: the one the
/// learner reads it in and the ones they can switch to. Everything the server sends in the
/// language comes in the learner's script.
struct ReadingScripts: Hashable, Sendable {
  let language: String
  var current: ReadingScript
  /// The one lessons are written in first.
  let choices: [Components.Schemas.ScriptChoice]

  /// Nil for a language written one way.
  init?(
    language: String?, current: ReadingScript?, choices: [Components.Schemas.ScriptChoice]
  ) {
    guard let language, let first = choices.first else {
      return nil
    }

    self.language = language
    self.current = current ?? first.code
    self.choices = choices
  }

  /// The switch the lesson's menu shows for the script that isn't the lessons' own.
  var other: Components.Schemas.ScriptChoice? {
    choices.dropFirst().first
  }
}

/// Main's script choice: the two greetings, Здраво and Zdravo, one picked. A tap saves it.
struct ReadingScriptRows: View {
  let scripts: ReadingScripts
  /// The script being saved; it shows picked until the save ends.
  let saving: ReadingScript?
  let pick: (ReadingScript) -> Void

  var body: some View {
    let picked = saving ?? scripts.current

    ForEach(scripts.choices, id: \.code) { choice in
      ChoiceRow(sample(choice.sample), detail: Text(choice.name), isPicked: choice.code == picked) {
        guard choice.code != picked else {
          return
        }

        pick(choice.code)
      }
    }
  }

  /// Read aloud in the language it's written in.
  private func sample(_ text: String) -> Text {
    var sample = AttributedString(text)
    sample.languageIdentifier = scripts.language
    return Text(sample)
  }

  static var title: Text {
    Text(
      "Alphabet", tableName: "Plan",
      comment:
        "[script-setting] Setting: the alphabet a language such as Serbian is shown in, Cyrillic or Latin"
    )
  }
}
