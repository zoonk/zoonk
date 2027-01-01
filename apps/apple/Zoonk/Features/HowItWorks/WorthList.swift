import SwiftUI

/// Main's `WorthList`: an exam's subjects by what they count, the first one where a plan starts; only
/// lines while it isn't known. A drawing sizes it by `drawingEm`; a page by the text size.
struct WorthList: View {
  /// A longer list ends on how many more there are, so none seems left out.
  private static let most = 6

  static func shown(_ worth: [ExamPage.SubjectWorth]) -> [ExamPage.SubjectWorth] {
    Array(worth.prefix(worth.count > most ? most - 1 : most))
  }

  /// What an unread notice still shows: a long list, and some of it worth more than the rest.
  private static let unread = [
    (share: 34.0, width: 0.72), (share: 22, width: 0.54), (share: 15, width: 0.8),
    (share: 11, width: 0.46), (share: 8, width: 0.66),
  ]

  let worth: [ExamPage.SubjectWorth]

  @Environment(\.drawingEm) private var em
  @Environment(\.stacksContent) private var isStacked

  var body: some View {
    let shown = Self.shown(worth)
    let heaviest = worth.map(\.share).max() ?? 0

    VStack(alignment: .leading, spacing: 0.1 * em) {
      if worth.isEmpty {
        ForEach(Array(Self.unread.enumerated()), id: \.offset) { index, subject in
          WorthRow(
            subject: nil, unreadWidth: subject.width, share: subject.share / Self.unread[0].share,
            isNext: index == 0)
        }
      } else {
        ForEach(Array(shown.enumerated()), id: \.offset) { index, subject in
          WorthRow(
            subject: subject, share: heaviest > 0 ? subject.share / heaviest : 0,
            isNext: index == 0)
        }
      }

      if worth.count > shown.count {
        DrawnText(
          Text(
            "\(worth.count - shown.count) more", tableName: "HowItWorks",
            comment: "Ends a short list of an exam's heaviest subjects: how many others it has."),
          size: 0.9
        )
        .foregroundStyle(.mutedForeground)
        .padding(.leading, isStacked ? 0.7 * 20 : 2.35 * em)
        .padding(.top, 0.3 * em)
        .padding(.bottom, 0.2 * em)
      }
    }
    .padding(0.6 * min(em, 20))
  }
}

private struct WorthRow: View {
  /// Nil while the exam's notice isn't read.
  let subject: ExamPage.SubjectWorth?
  var unreadWidth = 0.0
  /// Beside the heaviest one.
  let share: Double
  let isNext: Bool

  @Environment(\.drawingEm) private var em
  @Environment(\.drawingFill) private var fill
  @Environment(\.stacksContent) private var isStacked

  /// On a page at the largest text sizes, room kept for space would break words in two.
  private var room: CGFloat { min(em, 20) }

  var body: some View {
    HStack(alignment: .top, spacing: 0.75 * room) {
      if !isStacked {
        PlaceDot(isNext: isNext)
          .frame(width: 0.9 * em, height: 1.4 * em)
      }

      VStack(alignment: .leading, spacing: 0.28 * em) {
        if let subject {
          AccessibilityStack(
            alignment: .firstTextBaseline, spacing: 0.75 * room, stackedSpacing: 0
          ) {
            DrawnText(Text(withSigns: subject.name), weight: isNext ? .semibold : .medium)
              .frame(maxWidth: .infinity, alignment: .leading)

            if let questions = subject.questions {
              DrawnText(questionCount(questions), size: 0.85)
                .monospacedDigit()
                .foregroundStyle(.mutedForeground)
                .fixedSize()
            }
          }
          .frame(minHeight: 1.4 * em)
        } else {
          TextLine(share: unreadWidth)
            .frame(height: 1.4 * em)
        }

        Capsule()
          .fill(Color(.foreground).opacity(0.08))
          .overlay {
            LeadingShare(share: share, base: Capsule())
              .fill(Color(.foreground).opacity(isNext ? 1 : 0.35))
              .fillsFromStart()
          }
          .frame(height: 0.3 * room)
      }
    }
    .padding(.horizontal, 0.7 * room)
    .padding(.vertical, 0.3 * em)
    .background {
      if isNext {
        RoundedRectangle(cornerRadius: 0.6 * room, style: .continuous).fill(fill)
      }
    }
    .accessibilityElement(children: .combine)
  }
}
