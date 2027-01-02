import SwiftUI

/// What our subscription stands in for is named by what each app does, never by a product or its
/// price: both age.
private struct StudyApp {
  /// Nil on the folder's third row, which our card lies over.
  var name: LocalizedStringResource?
  let symbol: String
  let color: Color

  static let all = [
    StudyApp(
      name: .init(
        "Planner", table: "HowItWorks",
        comment:
          "Under an app's icon in a drawn phone folder: the kind of app it is, one that plans what to study. One short word if you can."
      ), symbol: "calendar", color: Color(art: 0x3F93FA)),
    StudyApp(
      name: .init(
        "Review", table: "HowItWorks",
        comment:
          "[noun] Under an app's icon in a drawn phone folder: the kind of app it is, one that brings back what was studied so it isn't forgotten, such as with flashcards. One short word if you can."
      ), symbol: "square.3.layers.3d", color: Color(art: 0xA276EA)),
    StudyApp(
      name: .init(
        "Quizzes", table: "HowItWorks",
        comment:
          "Under an app's icon in a drawn phone folder: the kind of app it is, one with questions to practice. One short word if you can."
      ), symbol: "checklist", color: Color(art: 0x00B19F)),
    StudyApp(
      name: .init(
        "AI chat", table: "HowItWorks",
        comment:
          "Under an app's icon in a drawn phone folder: the kind of app it is, a chat with an AI. Two short words at most."
      ), symbol: "message", color: Color(art: 0xDA60A8)),
    StudyApp(
      name: .init(
        "Languages", table: "HowItWorks",
        comment:
          "[language-subject] Under an app's icon in a drawn phone folder: the kind of app it is, one for learning languages. One short word if you can."
      ), symbol: "translate", color: Color(art: 0x24AF55)),
    StudyApp(
      name: .init(
        "Essays", table: "HowItWorks",
        comment:
          "Under an app's icon in a drawn phone folder: the kind of app it is, one that corrects essays. One short word if you can."
      ), symbol: "pencil.line", color: Color(art: 0xE06B0D)),
    StudyApp(
      symbol: "timer", color: Color(art: 0xE75E64)),
    StudyApp(
      symbol: "point.3.connected.trianglepath.dotted", color: Color(art: 0x7C83F8)),
    StudyApp(
      symbol: "chevron.left.forwardslash.chevron.right", color: Color(art: 0x009EE0)),
  ]
}

/// The apps someone studies with, in a phone's folder.
struct AppFolder: View {
  @Environment(\.drawingEm) private var stage

  var body: some View {
    let em = 0.65 * stage

    LazyVGrid(
      columns: Array(repeating: GridItem(.fixed(5 * em), spacing: 0.75 * em), count: 3),
      spacing: em
    ) {
      ForEach(Array(StudyApp.all.enumerated()), id: \.offset) { _, app in
        VStack(spacing: 0.5 * em) {
          DrawnSymbol(name: app.symbol, size: 2.1)
            .foregroundStyle(.white)
            .frame(width: 5 * em, height: 5 * em)
            .background(app.color, in: .rect(cornerRadius: 1.3 * em, style: .continuous))

          if let name = app.name {
            DrawnText(Text(name), size: 0.85, weight: .medium)
              .lineLimit(1)
              .minimumScaleFactor(0.7)
          }
        }
      }
    }
    .fixedSize()
    .environment(\.drawingEm, em)
    .padding(1.5 * em)
    .background(
      StagePaint.card.opacity(0.42), in: .rect(cornerRadius: 2.4 * em, style: .continuous))
  }
}

/// The one app beside a folder of them: its icon, its name and the same jobs, in our color.
struct OneAppCard: View {
  private static let blue = Color(
    uiColor: UIColor { traits in
      UIColor(Color(art: traits.userInterfaceStyle == .dark ? 0x86A8FF : 0x2050FB))
    })

  @Environment(\.drawingEm) private var stage

  var body: some View {
    let em = 0.67 * stage

    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: 1.25 * em) {
        Image(.zoonkMark)
          .resizable()
          .scaledToFit()
          .foregroundStyle(.white)
          .frame(width: 3.5 * em, height: 3.5 * em)
          .frame(width: 5.5 * em, height: 5.5 * em)
          .background(
            LinearGradient(
              colors: [Color(art: 0x133BF1), Color(art: 0x2156FF), Color(art: 0x3573F3)],
              startPoint: .topLeading, endPoint: .bottomTrailing),
            in: .rect(cornerRadius: 1.3 * em, style: .continuous))

        DrawnText(Text(verbatim: "Zoonk"), size: 2, weight: .semibold)
      }

      Rectangle()
        .fill(StagePaint.line)
        .frame(height: 0.0625 * stage)
        .padding(.top, 1.5 * em)
        .padding(.bottom, 1.25 * em)

      HStack(spacing: 0) {
        ForEach(Array(StudyApp.all.enumerated()), id: \.offset) { _, app in
          DrawnSymbol(name: app.symbol, size: 1.9)
            .frame(maxWidth: .infinity)
        }
      }
      .foregroundStyle(Self.blue)
    }
    .environment(\.drawingEm, em)
    .padding(1.5 * em)
  }
}
