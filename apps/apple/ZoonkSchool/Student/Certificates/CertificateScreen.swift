import SwiftUI
import ZoonkSchoolsAPI

struct CertificatePage: SchoolPage {
  let code: String

  var failureScreen: FailureScreen { .certificates }
  var screen: some View { CertificateScreen(code: code) }
}

/// A student's certificate as their school prints it. Whoever checks its code sees initials instead
/// of the name.
private struct CertificateScreen: View {
  private static let title = LocalizedStringResource("Your certificate", table: "Study")

  @Environment(SchoolDependencies.self) private var dependencies
  @State private var anchor = PrintAnchor()

  let code: String

  private var all: Resource<OwnCertificates> { dependencies.student.certificates }

  private var paper: CertificatePaper? {
    guard let all = all.value, let one = all.certificates.first(where: { $0.code == code }) else {
      return nil
    }

    return CertificatePaper(
      certificate: EarnedCertificate(
        code: one.code, name: all.name, title: one.title, completedOn: one.completedOn),
      school: all.school.name)
  }

  var body: some View {
    OwnPage(String(localized: Self.title), all) { _ in
      Section {
        if let paper {
          paper
            .border(Color.border)
            .listBlock()
        } else {
          Text("Page not found", tableName: "Study")
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
            .listBlock()
        }
      }
    }
    .toolbar {
      if let paper, UIPrintInteractionController.isPrintingAvailable {
        ToolbarItem(placement: .primaryAction) {
          Button {
            print(paper)
          } label: {
            Label {
              Text("Print", tableName: "Study", comment: "[button] Prints this page.")
            } icon: {
              Image(systemName: "printer")
            }
          }
          .background { PrintAnchorView(anchor: anchor) }
        }
      }
    }
  }

  private func print(_ paper: CertificatePaper) {
    guard let document = paper.document() else { return }
    PrintSheet.print(
      document, jobName: String(localized: Self.title), orientation: .portrait, from: anchor.view)
  }
}

/// Ink on paper in light and dark, since it's what comes out of the printer. Its letters grow with
/// the paper and not with the phone's text.
struct CertificatePaper: View {
  static let kind = LocalizedStringResource(
    "Certificate of completion", table: "Study",
    comment: "The kind of document, above the learner's name on a certificate.")

  /// Where anyone checks a certificate.
  private static let checkAt = "zoonk.com/c/"
  /// A4, in points.
  private static let sheet = CGSize(width: 595, height: 842)

  let certificate: EarnedCertificate
  let school: String

  var body: some View {
    GeometryReader { room in
      let unit = room.size.width / 100

      VStack(spacing: 0) {
        line(school, 3, .semibold, unit)
        Spacer()
        Text(Self.kind).font(.system(size: 2.4 * unit))
        line(certificate.name, 7, .semibold, unit).padding(.vertical, 3 * unit)
        line(certificate.title, 4, .medium, unit).padding(.bottom, 3 * unit)
        line(PlanDate.longText(certificate.completedOn), 2.4, .regular, unit)
        Spacer()
        Spacer().frame(height: 12 * unit)

        HStack(alignment: .bottom, spacing: 6 * unit) {
          VStack(spacing: unit) {
            Color.black.frame(height: 0.3 * unit)
            line(school, 2, .regular, unit)
          }

          VStack(alignment: .trailing, spacing: 0.5 * unit) {
            Text(
              "Verify this certificate", tableName: "Study",
              comment: "Above a certificate's code, which proves it's real."
            )
            .font(.system(size: 2 * unit))
            line(Self.checkAt + certificate.code, 2, .semibold, unit)
          }
          .fixedSize()
        }
      }
      .multilineTextAlignment(.center)
      .foregroundStyle(.black)
      .padding(6 * unit)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .border(.black, width: 0.3 * unit)
      .padding(0.9 * unit)
      .border(.black, width: 0.3 * unit)
      .padding(4 * unit)
    }
    .aspectRatio(Self.sheet.width / Self.sheet.height, contentMode: .fit)
    .background(.white)
    .accessibilityElement(children: .combine)
  }

  private func line(_ words: String, _ size: Double, _ weight: Font.Weight, _ unit: Double)
    -> some View
  {
    Text(verbatim: words)
      .font(.system(size: size * unit, weight: weight))
      .fixedSize(horizontal: false, vertical: true)
  }

  /// One sheet as a PDF, so its letters print as sharp as the printer can.
  @MainActor
  func document() -> Data? {
    let data = NSMutableData()
    var box = CGRect(origin: .zero, size: Self.sheet)

    guard let consumer = CGDataConsumer(data: data),
      let pdf = CGContext(consumer: consumer, mediaBox: &box, nil)
    else {
      return nil
    }

    let renderer = ImageRenderer(
      content: frame(width: Self.sheet.width, height: Self.sheet.height)
        .environment(\.locale, .appLanguage))
    renderer.render { _, draw in
      pdf.beginPDFPage(nil)
      draw(pdf)
      pdf.endPDFPage()
      pdf.closePDF()
    }

    return data as Data
  }
}
