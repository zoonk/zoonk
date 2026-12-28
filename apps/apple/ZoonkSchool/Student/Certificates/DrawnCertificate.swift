import SwiftUI

/// A course finished at school, by the code that proves it.
struct EarnedCertificate: Hashable, Sendable {
  let code: String
  /// Whose it is.
  let name: String
  let title: String
  /// Such as `2026-11-30`.
  let completedOn: String
}

/// The paper that says a course was finished, small enough for a screen that says so.
struct DrawnCertificate: View {
  let certificate: EarnedCertificate

  var body: some View {
    VStack(spacing: 8) {
      Image(systemName: "rosette")
        .typeStyle(.pageTitle)
        .foregroundStyle(Color(.success))
        .accessibilityHidden(true)
      Text(CertificatePaper.kind)
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      Text(verbatim: certificate.name)
        .typeStyle(.section)
      Text(withSigns: certificate.title)
        .typeStyle(.rowTitle)
      Text(verbatim: PlanDate.longText(certificate.completedOn))
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)
    }
    .multilineTextAlignment(.center)
    .padding(.horizontal, 20)
    .padding(.vertical, 32)
    .frame(maxWidth: .infinity)
    .overlay { RoundedRectangle(cornerRadius: Radius.sm).strokeBorder(Color.border) }
    .padding(10)
    .panel()
    .accessibilityElement(children: .combine)
  }
}
