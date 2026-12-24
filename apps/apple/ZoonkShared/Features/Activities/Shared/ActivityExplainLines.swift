import SwiftUI

/// Main's `ExplainLines`: what a board's check has to say in words, for Explain. The board itself
/// only draws the right state, so nothing on the screen moves to make room for a sentence.
struct ActivityExplainLines<Content: View>: View {
  var label: Text?
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let label {
        label
          .typeStyle(.body.weight(.medium))
          .foregroundStyle(.mutedForeground)
      }

      VStack(alignment: .leading, spacing: 10) {
        content
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// Main's `ExplainLine`: a line, an optional mark or number before it, and a quiet note under it.
struct ActivityExplainLine<Lead: View, Title: View, Note: View>: View {
  @ViewBuilder let lead: Lead
  @ViewBuilder let title: Title
  @ViewBuilder let note: Note

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 10) {
      lead

      VStack(alignment: .leading, spacing: 2) {
        title
          .typeStyle(.rowTitle)

        note
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .accessibilityElement(children: .combine)
  }
}

extension ActivityExplainLine where Lead == EmptyView {
  init(@ViewBuilder title: () -> Title, @ViewBuilder note: () -> Note) {
    self.init(lead: { EmptyView() }, title: title, note: note)
  }
}

extension ActivityExplainLine where Note == EmptyView {
  init(@ViewBuilder lead: () -> Lead, @ViewBuilder title: () -> Title) {
    self.init(lead: lead, title: title, note: { EmptyView() })
  }
}

extension ActivityExplainLine where Lead == EmptyView, Note == EmptyView {
  init(@ViewBuilder title: () -> Title) {
    self.init(lead: { EmptyView() }, title: title, note: { EmptyView() })
  }
}

/// A numbered line's number, as main's `w-4` lead.
struct ActivityExplainNumber: View {
  let number: Int

  @ScaledMetric(relativeTo: .subheadline) private var width = 16.0

  var body: some View {
    Text(number, format: .number)
      .typeStyle(.body.monospacedDigit())
      .foregroundStyle(.mutedForeground)
      .frame(minWidth: width, alignment: .leading)
  }
}

/// A right or wrong mark before a line.
struct ActivityExplainMark: View {
  let isRight: Bool

  var body: some View {
    Image(systemName: isRight ? "checkmark" : "xmark")
      .typeStyle(.body.weight(.semibold))
      .foregroundStyle(isRight ? Color.successText : .destructiveText)
      .accessibilityLabel(
        isRight
          ? Text(
            "Right", tableName: "Activities",
            comment: "[tile-placement] VoiceOver: a tile the learner placed right")
          : Text(
            "Wrong", tableName: "Activities",
            comment: "[tile-placement] VoiceOver: a tile the learner placed wrong")
      )
  }
}
