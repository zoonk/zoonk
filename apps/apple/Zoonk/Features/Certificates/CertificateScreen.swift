import SwiftUI
import UIKit

/// The learner's own certificate, as main's page: what it says, what they can do with it, its
/// picture, its details, what it means and what it covers. A locked one shows its card and facts,
/// with the subscription gate in its bar.
struct CertificateScreen: View {
  @Environment(CertificatesStore.self) private var store

  let code: String

  var body: some View {
    Group {
      switch store.certificate(code: code) {
      case .issued(let certificate):
        CertificateDetail(certificate: certificate)
      case .locked(let facts):
        LockedCertificateDetail(facts: facts)
      // One just earned joins the list when it's read again.
      case nil where store.list.isRefreshing:
        ProgressView()
      case nil:
        SettingsLoadingState(state: store.list.state) {
          Task { await store.list.refresh() }
        }
      }
    }
    .navigationTitle(
      Text("Certificate", tableName: "Certificates", comment: "Title of one certificate's page")
    )
    .toolbarTitleDisplayMode(.inline)
    .loads(store.list)
  }
}

/// A certificate opened outside the list, over the screen that opened it.
struct CertificateSheet: View {
  @Environment(\.dismiss) private var dismiss

  let code: String

  var body: some View {
    NavigationStack {
      CertificateScreen(code: code)
        .sheetClose(dismiss.callAsFunction)
    }
  }
}

private struct CertificateDetail: View {
  @Environment(SessionStore.self) private var session
  @Environment(\.stacksContent) private var stacksContent
  @State private var isZoomed = false
  @State private var isLinkedInShown = false
  @State private var isEditingName = false
  @State private var nameDraft = ""
  @State private var printAnchor = PrintAnchor()
  /// False when the certificate couldn't be read for printing, while the learner is on the page.
  @State private var printing = VisitRequest<Bool>()
  @State private var nameSave = VisitRequest<ProfileSave>()
  @State private var linkCopied = false

  let certificate: Certificate

  /// The live profile name: a rename shows here before the certificate is read again.
  private var name: String {
    session.account?.user.name.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
  }

  /// Sharing, printing and saving wait for the name that goes on the certificate.
  private var isReady: Bool {
    !name.isEmpty
  }

  /// A rename waits for the pictures drawn with the new name; pull to refresh reads them again.
  private var picturesAreCurrent: Bool {
    certificate.facts.recipientName == name
  }

  var body: some View {
    ZoonkList {
      CertificateHeading(facts: certificate.facts, isIssued: true)

      if name.isEmpty {
        Section {
          CertificateNameEditor(name: $nameDraft, current: "", saving: nameSave) {}
        }
      } else {
        actions
      }

      Section {
        Button {
          isZoomed = true
        } label: {
          VStack(alignment: .leading, spacing: 12) {
            CertificatePicture(url: certificate.pictures.screen, facts: certificate.facts)
            Label {
              Text("See full certificate", tableName: "Certificates")
            } icon: {
              Image(systemName: "arrow.up.left.and.arrow.down.right")
            }
            .typeStyle(.note.weight(.medium))
          }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text("See full certificate", tableName: "Certificates"))
        .accessibilityValue(certificate.facts.spokenTitle)
        .listRowSeparator(.hidden)
      }

      CertificateDetails(facts: certificate.facts) {
        if isReady {
          nameRow
        }
      } link: {
        linkRow
      } footer: {
        SectionFooter { linkNote }
      }

      CertificateMeaning(facts: certificate.facts)
      CertificateCovered(facts: certificate.facts)
    }
    .barTitleAfterHero(certificate.facts.rowName)
    .presentsCover(isPresented: $isZoomed) {
      CertificateZoom(certificate: certificate)
    }
    .presentsSheet(isPresented: $isLinkedInShown) {
      CertificateLinkedInSheet(certificate: certificate)
        .zoonkSheet()
    }
    .onDisappear {
      nameSave.leave()
      printing.leave()
    }
    .sensoryFeedback(.success, trigger: linkCopied) { _, copied in copied }
    .task(id: linkCopied) {
      guard linkCopied else {
        return
      }

      try? await Task.sleep(for: .seconds(2))
      linkCopied = false
    }
  }

  private var shareLink: some View {
    ShareLink(
      item: certificate.post,
      subject: Text(certificate.facts.name),
      message: Text(certificate.shareMessage),
      preview: SharePreview(certificate.facts.name, image: certificate.post)
    ) {
      Label {
        Text("Share", tableName: "Certificates", comment: "Shares a certificate")
      } icon: {
        Image(systemName: "square.and.arrow.up")
      }
    }
    // main-action-in-page -- The first of four things to do with the picture they sit under.
    .buttonStyle(.mainAction)
    .disabled(!picturesAreCurrent)
  }

  private var actions: some View {
    Section {
      ViewThatFits(in: .horizontal) {
        HStack(spacing: 8) {
          shareLink
          fileActions
          linkedInButton
        }
        .buttonSizing(.fitted)

        VStack(spacing: 8) {
          shareLink
          SharedButtonRow { fileActions }
          linkedInButton
        }
        .buttonSizing(.flexible)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .buttonStyle(.outline)
      .controlSize(.large)
      .listRowSeparator(.hidden)
    } footer: {
      if printing.outcome == false {
        FailureLine(
          message: LocalizedStringResource(
            "That didn’t work. Try again in a moment.", table: "Certificates"))
      }
    }
  }

  @ViewBuilder private var fileActions: some View {
    BusyButton(isBusy: printing.isRunning, icon: .print, action: printCertificate) {
      Text("Print", tableName: "Certificates", comment: "Prints a certificate")
        .background { PrintAnchorView(anchor: printAnchor) }
    }
    .disabled(!picturesAreCurrent)

    ShareLink(
      item: certificate.document,
      preview: SharePreview(certificate.fileName, image: certificate.document)
    ) {
      Label {
        Text(
          "Download", tableName: "Certificates",
          comment: "Saves the certificate's picture to Photos or Files")
      } icon: {
        Image(systemName: "square.and.arrow.down")
      }
    }
    .disabled(!picturesAreCurrent)
  }

  private var linkedInButton: some View {
    Button {
      isLinkedInShown = true
    } label: {
      Label {
        Text(
          "Add to LinkedIn", tableName: "Certificates")
      } icon: {
        Image("Brands/linkedin")
          .resizable()
          .scaledToFit()
          .frame(width: 18, height: 18)
      }
    }
  }

  @ViewBuilder private var nameRow: some View {
    if isEditingName {
      CertificateNameEditor(name: $nameDraft, current: name, saving: nameSave) {
        isEditingName = false
      }
    } else {
      Button {
        nameDraft = name
        isEditingName = true
      } label: {
        CertificateDetailRow(
          label: Text(
            "Name", tableName: "Certificates",
            comment:
              "[recipient-full-name] Labels the learner's full name, as their certificates print it"
          )
        ) {
          // Stacked, the name keeps its lines together and Change goes under it.
          AccessibilityStack(alignment: .firstTextBaseline, spacing: 8) {
            Text(name)
              .typeWeight(.medium)

            Text(
              "Change", tableName: "Certificates", comment: "Changes the name on the certificates"
            )
            .softLink()
            .typeWeight(.semibold)
          }
        }
      }
    }
  }

  /// Main's link row: the page's address on one line, its code always whole, and the Copy every
  /// certificate field has. At accessibility sizes the address wraps over Copy.
  private var linkRow: some View {
    CertificateDetailRow(
      label: Text(
        "Link", tableName: "Certificates", comment: "Labels a certificate's web address")
    ) {
      AccessibilityStack(spacing: 8) {
        if stacksContent {
          Text(verbatim: certificate.shownURL)
            .typeStyle(.data)
            .multilineTextAlignment(.leading)
        } else {
          CertificateAddress(shown: certificate.shownURL)
            .accessibilityLabel(Text(verbatim: certificate.shownURL))
        }

        CertificateCopyButton(isCopied: linkCopied) {
          UIPasteboard.general.string = certificate.url.absoluteString
          linkCopied = true
          announcePolitely(String(localized: Self.linkCopiedLine))
        }
        .accessibilityLabel(
          linkCopied
            ? Text(Self.linkCopiedLine)
            : Text("Copy link", tableName: "Certificates", comment: "Copies a certificate's link"))
      }
    }
  }

  private var linkNote: Text {
    Text(
      "Anyone with the link can see this certificate.",
      tableName: "Certificates")
  }

  private static var linkCopiedLine: LocalizedStringResource {
    LocalizedStringResource(
      "Link copied", table: "Certificates", comment: "A certificate's link was copied")
  }

  private func printCertificate() {
    let identity = session.authenticatedSession

    printing.run { [certificate, session, printAnchor] in
      guard let data = try? await certificate.document.data() else {
        return false
      }

      if !Task.isCancelled, session.authenticatedSession == identity {
        PrintSheet.print(
          data, jobName: certificate.fileName, orientation: .landscape, from: printAnchor.view)
      }

      return true
    }
  }
}

private struct LockedCertificateDetail: View {
  let facts: CertificateFacts

  var body: some View {
    ZoonkList {
      CertificateHeading(facts: facts, isIssued: false)

      Section {
        LockedCertificateCard(facts: facts)
          .listRowSeparator(.hidden)
      }

      CertificateDetails(facts: facts) {
        EmptyView()
      } link: {
        EmptyView()
      } footer: {
        EmptyView()
      }

      CertificateMeaning(facts: facts)
      CertificateCovered(facts: facts)
    }
    .barTitleAfterHero(facts.rowName)
    // The gate itself, since the learner opened the certificate: no card about a paid plan.
    .bottomBar(
      note: BarNote(
        String(
          localized: "Certificates need a subscription", table: "Certificates",
          comment: "On a certificate a learner earned without a subscription"),
        tone: .status)
    ) {
      SubscribeButton()
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
    }
  }
}

/// Main's `CertificateIntro`: an issued one claims it's verified and when it was issued; a locked
/// one isn't issued yet, so it claims neither.
private struct CertificateHeading: View {
  let facts: CertificateFacts
  let isIssued: Bool

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 10) {
        if isIssued {
          Chip(
            Text("Verified certificate · issued by Zoonk", tableName: "Certificates"),
            systemImage: "checkmark.seal", tone: .success)
        }

        Text(facts.sentence)
          .typeStyle(.heroTitle)
          .foregroundStyle(Color(.foreground))
          .accessibilityAddTraits(.isHeader)
          .heroTitle()

        if isIssued {
          // Details' date form, kept on one line.
          Text(
            "Certificate of completion, issued on \(facts.completedOnLong.replacing(" ", with: "\u{00A0}")).",
            tableName: "Certificates",
            comment:
              "Under an issued certificate's heading; the argument is a date like October 28, 2026"
          )
          .typeStyle(.lead)
          .foregroundStyle(.mutedForeground)
        }
      }
      .padding(.bottom, 8)
      .listRowSeparator(.hidden)
    }
  }
}

/// Main's `CertificateDetails`: everything the certificate says, as text. The owner's name leads
/// and its link ends an issued one.
private struct CertificateDetails<Name: View, Link: View, Footer: View>: View {
  let facts: CertificateFacts
  @ViewBuilder let name: Name
  @ViewBuilder let link: Link
  @ViewBuilder let footer: Footer

  var body: some View {
    Section {
      name

      if let level = facts.courseLevel {
        CertificateDetailRow(
          label: Text("Level", tableName: "Certificates", comment: "A course certificate's level")
        ) {
          Text(level.title(audience: facts.audience))
            .typeWeight(.medium)
        }
      }

      CertificateDetailRow(
        label: Text(
          "Completed", tableName: "Certificates",
          comment:
            "[certificate-fact] A certificate's fact: the day the learner finished the course or level."
        ),
        isData: true
      ) {
        Text(facts.completedOnLong)
      }

      if let lessons = facts.lessonsStudied, lessons > 0 {
        CertificateDetailRow(
          label: Text(
            "Lessons studied", tableName: "Certificates",
            comment:
              "A certificate's fact: how many of the plan's lessons the learner studied."),
          isData: true
        ) {
          Text(lessons, format: .number)
        }
      }

      if let lessons = facts.lessonsTestedOut, lessons > 0 {
        CertificateDetailRow(
          label: Text(
            "Passed by test", tableName: "Certificates",
            comment:
              "A certificate's fact: lessons the learner skipped by passing a test, said for outsiders."
          ),
          isData: true
        ) {
          Text(lessons, format: .number)
        }
      }

      if let minutes = facts.minutes, minutes > 0 {
        CertificateDetailRow(
          label: Text(
            "Study time", tableName: "Certificates",
            comment:
              "[certificate-workload] A certificate's fact: about how long the studied lessons take. In Brazilian Portuguese: “Carga horária”."
          ),
          isData: true
        ) {
          Text(
            "about \(studyDuration(minutes: roundStudyMinutes(minutes)))",
            tableName: "Certificates",
            comment:
              "A certificate's study time, the plan's estimate for the lessons studied, such as “about 41 hr”. Brazilian schools read it as the certificate's workload (carga horária)."
          )
        }
      }

      if !facts.locked {
        CertificateDetailRow(
          label: Text(
            "Certificate ID", tableName: "Certificates",
            comment: "Labels a certificate's code, which anyone can check"),
          isData: true
        ) {
          Text(verbatim: facts.groupedCode)
        }
      }

      link
    } header: {
      SectionTitle(
        Text("Details", tableName: "Certificates", comment: "Heading over a certificate's facts"))
    } footer: {
      footer
    }
  }
}

/// Main's `DetailRow`: a quiet label, and the value in ink, mono for numbers and dates.
private struct CertificateDetailRow<Value: View>: View {
  let label: Text
  var isData = false
  @ViewBuilder let value: Value

  var body: some View {
    LabeledContent {
      value
        .typeStyle(isData ? .data : .note)
        .foregroundStyle(Color(.foreground))
        .multilineTextAlignment(.trailing)
    } label: {
      label
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    }
  }
}

/// Main's `CertificateMeaning`: how Zoonk decided to issue this kind of certificate, and what it
/// isn't.
private struct CertificateMeaning: View {
  /// Main's `leading-relaxed` paragraphs at 15pt.
  private static let paragraphStyle = TypeStyle(
    size: 15, relativeTo: .subheadline, weight: .regular, lineHeight: 1.625)

  @ScaledMetric(relativeTo: .subheadline) private var paragraphSpacing = 10.0

  let facts: CertificateFacts

  private var paragraphs: [String] {
    let nameNote = String(
      localized: "Names aren’t checked against an ID.", table: "Certificates")

    if facts.kind == .languageLevel {
      return [
        String(
          localized: "For finishing this level, studying at least half of its lessons.",
          table: "Certificates"),
        String(
          localized:
            "Levels are aligned with the CEFR, the Common European Framework of Reference for Languages. This is not an official exam result.",
          table: "Certificates")
          + " " + nameNote,
      ]
    }

    let issued =
      facts.courseLevel == nil
      ? String(
        localized: "For finishing every lesson and quiz of this plan.",
        table: "Certificates")
      : String(
        localized: "For finishing every lesson and quiz of this level.",
        table: "Certificates")

    return [
      issued,
      String(
        localized: "A record of completion on Zoonk, not academic credit.",
        table: "Certificates")
        + " " + nameNote,
    ]
  }

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: paragraphSpacing) {
        SectionTitle(Text("What this certificate means", tableName: "Certificates"))

        ForEach(paragraphs, id: \.self) { paragraph in
          Text(verbatim: paragraph)
            .typeStyle(Self.paragraphStyle)
            .foregroundStyle(.mutedForeground)
        }
      }
      .listRowSeparator(.hidden)
    }
  }
}

/// Main's `CertificateCovered`: a course's chapters, or what a language level's learner can do.
private struct CertificateCovered: View {
  let facts: CertificateFacts

  var body: some View {
    let lines = facts.kind == .course ? facts.topics : facts.canDo

    if !lines.isEmpty {
      Section {
        ForEach(lines, id: \.self) { line in
          MarkedRow {
            StatusMark(status: .done)
          } content: {
            Text(line)
          } end: {
            EmptyView()
          }
        }
      } header: {
        SectionTitle(
          facts.kind == .course
            ? Text(
              "Topics covered", tableName: "Certificates",
              comment:
                "Above the topics a finished course covered, on its certificate.")
            : Text(
              "Can do", tableName: "Certificates",
              comment: "Heading over what a language certificate's learner can do")
        ) {
          if facts.kind == .course {
            Text(lines.count, format: .number)
          }
        }
      }
    }
  }
}

private struct CertificateZoom: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.imageLoader) private var images
  @State private var image: UIImage?
  @State private var hasFailed = false

  let certificate: Certificate

  var body: some View {
    NavigationStack {
      Group {
        if let image {
          ZoomableImage(image: image)
            .accessibilityElement()
            .accessibilityLabel(certificate.facts.spokenTitle)
            .accessibilityAddTraits(.isImage)
        } else if hasFailed {
          PageLoadFailure {
            Label {
              Text(
                "This certificate didn’t load.", tableName: "Certificates",
                comment: "Over the full view of a certificate whose picture didn't load")
            } icon: {
              Image(systemName: "wifi.exclamationmark")
            }
          } retry: {
            hasFailed = false
            await load()
          }
        } else {
          ProgressView()
        }
      }
      .sheetClose(dismiss.callAsFunction)
    }
    .task { await load() }
  }

  private func load() async {
    image = await images?.image(
      for: certificate.pictures.screen, token: nil,
      maxPixelSize: CertificatePicture.Size.page.rawValue)
    hasFailed = image == nil && !Task.isCancelled
  }
}
