import SwiftUI

/// A pair still to earn, tried on by the learner's own buddy: its name, how to earn it, how far a
/// counted one has come, and the feature's own start. A paid feature looks like any other: its gate
/// shows only when the learner tries it.
struct GlassesPreviewSheet: View {
  let look: BuddyLook
  /// The buddy's name, for the rule and the start that ask it a question.
  let buddy: String
  let pair: GlassesPair
  let item: CollectionPair
  /// Closes the sheet, then opens the feature over the page.
  let start: (CollectionOpens) -> Void

  @ScaledMetric(relativeTo: .largeTitle) private var height = 176.0

  private var tried: BuddyLook {
    var look = look
    look.glasses = pair.glasses
    return look
  }

  var body: some View {
    DetailsSheet(title: pair.name) {
      Section {
        VStack(spacing: 24) {
          pair.howToEarn(buddy: buddy)
            .typeStyle(.reading)
            .foregroundStyle(.mutedForeground)
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity)

          BuddyFigure(look: tried, height: height, expression: .happy)
            .accessibilityHidden(true)
            .layoutBlock(.graphic)

          if pair.isCounted, let current = item.current, let target = item.target, target > 0 {
            let progress = pair.count(current: current, target: target)

            VStack(spacing: 8) {
              Meter(value: Double(current), total: Double(target))
                .frame(maxWidth: 240)
                .accessibilityHidden(true)
                .layoutBlock(.graphic)

              progress
                .layoutBlock(.readout, text: progress)
                .typeStyle(.data)
                .foregroundStyle(.mutedForeground)
                .multilineTextAlignment(.center)
            }
          }
        }
        .padding(.vertical, 8)
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
      }
    } footer: {
      if let opens = item.opens?.value1 {
        Button {
          start(opens)
        } label: {
          pair.action(buddy: buddy)
        }
        .buttonStyle(.mainAction)
        .controlSize(.large)
        .keyboardShortcut(.defaultAction)
      }
    }
  }
}
