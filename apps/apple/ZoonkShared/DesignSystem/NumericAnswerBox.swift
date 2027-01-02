import SwiftUI

/// Main's `NumericAnswerField`: the number as the learner types it, its unit beside it and the
/// entry's rule over it. A typing error takes the rule's line, or goes under a field with no rule,
/// so the field never moves. Checked, the field takes its verdict's line and mark. Its label is for
/// VoiceOver only: the question over the field already says what goes in it.
struct NumericAnswerBox: View {
  private var editor = NumericFieldEditor()
  @Binding var text: String
  var locale: Locale = .appLanguage
  let unit: String?
  var unitLeads = false
  var rule: LocalizedStringResource?
  var invalidHint: LocalizedStringResource?
  let isRight: Bool?
  let isLocked: Bool
  var focusesOnAppear = false
  /// What VoiceOver calls the field, such as the question it answers.
  var label = Text("Your answer", tableName: "Practice")
  var placeholder: Text?
  var onSubmit: () -> Void = {}

  @FocusState private var isFocused: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if let rule {
        ZStack(alignment: .topLeading) {
          note(rule).opacity(invalidHint == nil ? 1 : 0).accessibilityHidden(invalidHint != nil)
          if let invalidHint {
            error(invalidHint)
          }
        }
      }

      field

      if rule == nil, let invalidHint {
        error(invalidHint)
      }
    }
    .onAppear { isFocused = focusesOnAppear && !isLocked }
  }

  private var field: some View {
    let number = NumericFieldText(text, prefix: unitLeads ? unit : nil, locale: locale)
    return HStack(spacing: 8) {
      if let unit, unitLeads, number.displayed.isEmpty || number.prefix.isEmpty {
        Text(verbatim: unit).foregroundStyle(.mutedForeground).accessibilityHidden(true)
      }

      LabeledTextField(
        text: editor.binding(number, onChange: { text = $0 }), selection: editor.$selection,
        prompt: placeholder ?? Text(verbatim: "")
      ) {
        label
      }
      // The decimal pad has no minus or slash, and an answer can be negative or a fraction.
      .keyboardType(.numbersAndPunctuation)
      .submitLabel(.done)
      .focused($isFocused)
      .modifier(PracticeFieldFocus())
      .disabled(isLocked)
      .onSubmit(onSubmit)
      .accessibilityHint(Text(verbatim: unit ?? ""))

      if let unit, !unitLeads {
        Text(verbatim: unit).foregroundStyle(.mutedForeground).accessibilityHidden(true)
      }

      FieldMark(isRight: isRight)
    }
    .typeStyle(.lessonText.monospacedDigit())
    .fieldBorder(
      isFocused: isFocused, isInvalid: invalidHint != nil, isRight: isRight, minHeight: 56)
  }

  private func note(_ text: LocalizedStringResource) -> some View {
    Text(text)
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
  }

  private func error(_ text: LocalizedStringResource) -> some View {
    FailureLine(message: text, reports: nil)
      .typeStyle(.body)
  }
}
