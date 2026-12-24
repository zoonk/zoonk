import SwiftUI

struct LessonRecapView: View {
  let recap: LessonRecap
  @Binding var isExpanded: Bool

  var body: some View {
    DisclosureGroup(isExpanded: $isExpanded) {
      LessonRecapContent(recap: recap)
        .padding(.top, 8)
    } label: {
      RowLayout {
        // Main's TextQuote. The system names this symbol "Lyrics", which says nothing here.
        Image(systemName: "text.quote")
          .accessibilityRepresentation { EmptyView() }
      } words: {
        VStack(alignment: .leading, spacing: 4) {
          Text(
            "From the lesson", tableName: "Player",
            comment: "Heading of the panel that recaps the lesson, not a button.")

          if let title {
            LessonRichText(title)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }
        }
      } value: {
        EmptyView()
      }
    }
  }

  private var title: String? { recap.title }
}

struct LessonRecapSection: View {
  let recap: LessonRecap

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(
        "From the lesson", tableName: "Player",
        comment: "Heading of the panel that recaps the lesson, not a button."
      )
      .typeStyle(.body.weight(.medium))
      .foregroundStyle(.mutedForeground)
      .accessibilityAddTraits(.isHeader)

      if let title = recap.title {
        LessonRichText(title)
          .typeStyle(.body.weight(.semibold))
          .accessibilityAddTraits(.isHeader)
      }

      LessonRecapContent(recap: recap)
    }
  }
}

extension LessonRecap {
  var title: String? {
    switch step.content {
    case .explanation(let explanation): explanation.title
    case .workedExample(let example): example.title
    default: nil
    }
  }
}

private struct LessonRecapContent: View {
  let recap: LessonRecap

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      content
    }
    .typeStyle(.body)
  }

  @ViewBuilder
  private var content: some View {
    switch recap.step.content {
    case .explanation(let explanation):
      if let tip = explanation.tip {
        GrammarTipSteps(tip: tip, size: .row)
      } else {
        LessonTextBlocks(explanation.text, mark: recap.mark)
      }
      visual(explanation.visual)
    case .workedExample(let example):
      workedExample(example)
    default:
      EmptyView()
    }
  }

  @ViewBuilder
  private func workedExample(_ example: WorkedExampleContent) -> some View {
    LessonTextBlocks(example.problem, mark: recap.mark)

    ForEach(Array(example.steps.enumerated()), id: \.offset) { index, solved in
      HStack(alignment: .firstTextBaseline, spacing: 10) {
        LessonListNumber(number: index + 1, size: .row)

        VStack(alignment: .leading, spacing: 4) {
          LessonTextBlocks(solved.text, mark: recap.mark)

          if let math = solved.math {
            DisplayFormula(inline: LessonMath.typeset(math))
          }
        }
      }
      .accessibilityElement(children: .combine)
    }

    VStack(alignment: .leading, spacing: 4) {
      Text("Result", tableName: "Player")
        .typeWeight(.medium)
        .foregroundStyle(.mutedForeground)

      LessonTextBlocks(example.result, mark: recap.mark)
    }

    visual(example.visual)
  }

  @ViewBuilder
  private func visual(_ visual: LessonVisual?) -> some View {
    if let visual {
      LessonVisualView(visual: visual)
    }
  }
}
