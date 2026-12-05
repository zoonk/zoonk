import SwiftUI

/// Main's `DrawnCertificate`: the certificate drawn, so the learner's name, what it certifies and
/// the day read at a story screen's size, the same for every learner. An earned certificate is
/// white paper in dark mode too, as its picture is, so it carries its own ink.
struct CertificateDrawing: View {
  @Environment(\.colorScheme) private var colorScheme

  let facts: CertificateFacts

  private static let ink = Color(red: 0x12 / 255, green: 0x12 / 255, blue: 0x14 / 255)
  private static let muted = Color(red: 0x64 / 255, green: 0x64 / 255, blue: 0x6b / 255)
  private static let mark = Color(red: 0x4b / 255, green: 0x95 / 255, blue: 0xe5 / 255)
  private static let line = Color.black.opacity(0.13)

  var body: some View {
    GeometryReader { proxy in
      let unit = proxy.size.width / 100

      VStack(spacing: 0) {
        Image(systemName: "rosette")
          .font(.system(size: 9 * unit, weight: .light))
          .foregroundStyle(Self.mark)

        Text(
          "Certificate of completion", tableName: "Certificates",
          comment: "The kind of document, above the learner's name on a certificate."
        )
        .font(.system(size: 3.2 * unit, weight: .medium))
        .foregroundStyle(Self.muted)
        .padding(.top, 2.5 * unit)

        if let name = facts.recipientName, !name.isEmpty {
          Text(name)
            .font(.system(size: 7.5 * unit, weight: .semibold))
            .tracking(-0.03 * 7.5 * unit)
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            .padding(.top, 2 * unit)
        } else {
          Capsule()
            .fill(Self.line)
            .frame(width: 50 * unit, height: 2.4 * unit)
            .padding(.top, 4.5 * unit)
            .padding(.bottom, 2 * unit)
        }

        Text(facts.name)
          .font(.system(size: 4.4 * unit, weight: .medium))
          .lineLimit(2)
          .padding(.top, 1.5 * unit)

        Text(facts.completedOnLong)
          .font(.system(size: 3.2 * unit, design: .monospaced))
          .monospacedDigit()
          .foregroundStyle(Self.muted)
          .padding(.top, 3.5 * unit)
      }
      .multilineTextAlignment(.center)
      .foregroundStyle(Self.ink)
      .padding(.horizontal, 6 * unit)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .overlay {
        RoundedRectangle(cornerRadius: 1.5 * unit, style: .continuous)
          .strokeBorder(Self.line)
      }
      .padding(3 * unit)
    }
    .aspectRatio(CertificateFacts.aspectRatio, contentMode: .fit)
    .background(.white, in: .rect(cornerRadius: Radius.md, style: .continuous))
    .overlay {
      RoundedRectangle(cornerRadius: Radius.md, style: .continuous)
        .strokeBorder(colorScheme == .dark ? Color.white.opacity(0.1) : Self.line)
    }
    .accessibilityElement()
    .accessibilityLabel(facts.sentence)
    .accessibilityAddTraits(.isImage)
  }
}
