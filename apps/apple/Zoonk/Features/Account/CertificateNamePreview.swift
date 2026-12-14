import SwiftUI

/// Main's `CertificateNamePreview`: where the name prints, drawn as a certificate's sheet, white in
/// dark mode as the real one is, with the name as it's typed. VoiceOver hears the field instead.
struct CertificateNamePreview: View {
  let name: String

  @Environment(\.colorScheme) private var colorScheme
  @ScaledMetric(relativeTo: .title2) private var lineWidth = 112.0

  private var shown: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }

  var body: some View {
    VStack(spacing: 12) {
      sheet.accessibilityHidden(true)
      Text("Name on your certificates", tableName: "Certificates")
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
    }
    .padding(12)
    .background(Color.muted, in: .rect(cornerRadius: 16))
  }

  private var sheet: some View {
    ZStack {
      Color.clear.aspectRatio(297 / 210, contentMode: .fit)
      VStack(spacing: 12) {
        Image(systemName: "rosette")
          .typeStyle(.readout)
          .foregroundStyle(.black.opacity(0.4))

        Group {
          if shown.isEmpty {
            Text(
              "Your name", tableName: "Account",
              comment:
                "Shown on a certificate where the learner's name goes, until they add one to their profile."
            )
            .foregroundStyle(.black.opacity(0.6))
          } else {
            Text(verbatim: shown)
              .foregroundStyle(.black.opacity(0.85))
          }
        }
        .typeStyle(TypeStyle(size: 24, relativeTo: .title2, weight: .semibold))
        .lineLimit(2)
        .multilineTextAlignment(.center)
        .truncationMode(.tail)

        Capsule()
          .fill(.black.opacity(0.1))
          .frame(height: 4)
          .frame(width: lineWidth)
      }
      .padding(24)
      .fixedSize(horizontal: false, vertical: true)
    }
    .background {
      RoundedRectangle(cornerRadius: 8)
        .fill(.white)
        .strokeBorder(.black.opacity(0.07))
        .shadow(color: .black.opacity(colorScheme == .dark ? 0 : 0.12), radius: 16, y: 12)
    }
  }
}
