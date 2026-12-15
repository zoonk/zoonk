import SwiftUI

/// Every certificate the learner earned, newest first, in one list. One earned without a
/// subscription looks like any other.
struct CertificatesScreen: View {
  @Environment(CertificatesStore.self) private var store
  @ScaledMetric(relativeTo: .body) private var pictureWidth = 72.0

  let open: (_ code: String) -> Void

  var body: some View {
    Group {
      switch store.list.state {
      case .loaded(let certificates):
        ZoonkList {
          CertificatesHeader()

          Section {
            ForEach(certificates) { certificate in
              row(certificate)
            }
          }
        }
      case .empty:
        EmptyCertificates()
      case .idle, .loading, .failed:
        SettingsLoadingState(state: store.list.state) {
          Task { await store.list.refresh() }
        }
      }
    }
    .barTitleAfterHero(
      String(
        localized: "Certificates", table: "Certificates",
        comment: "Title of the learner's certificates")
    )
    .loads(store.list)
  }

  private func row(_ certificate: OwnedCertificate) -> some View {
    Button {
      open(certificate.id)
    } label: {
      ListRow(
        Text(certificate.facts.rowName), descriptionFacts: certificate.facts.rowLine,
        alignment: .center
      ) {
        Group {
          switch certificate {
          case .issued(let issued):
            CertificatePicture(url: issued.pictures.screen, facts: issued.facts, size: .thumbnail)
          case .locked(let facts):
            LockedCertificateCard(facts: facts, size: .thumbnail)
          }
        }
        .frame(width: pictureWidth)
        .accessibilityHidden(true)
      } trailing: {
        EmptyView()
      }
      .disclosureChevron()
    }
  }
}

/// The sidebar's Certificates on iPad, where a certificate opens on the tab's own stack rather than
/// the account sheet's.
struct CertificatesTabScreen: View {
  @Environment(AppRouter.self) private var router

  var body: some View {
    CertificatesScreen { code in
      router.open(.certificate(code: code))
    }
  }
}

/// Main's `CertificatesHeader`: the page's title.
private struct CertificatesHeader: View {
  var body: some View {
    Section {
      PageHeader(
        LocalizedStringResource(
          "Certificates", table: "Certificates", comment: "Title of the learner's certificates")
      )
    }
  }
}

private struct EmptyCertificates: View {
  @Environment(AppRouter.self) private var router
  var body: some View {
    ZoonkList {
      CertificatesHeader()

      Section {
        SectionTitle(
          Text(
            "No certificates yet", tableName: "Certificates",
            comment: "Heading above the requirements for a first certificate"))
        ListRow(
          Text(
            "Finish a level or plan", tableName: "Certificates",
            comment: "A certificate covers a course level or a plan")
        ) {
          RowSymbol("flag")
        }
        ListRow(
          Text(
            "Study at least half the lessons", tableName: "Certificates",
            comment: "The minimum share actually studied to earn a certificate"),
          description: Text(
            "Lessons you test out of don’t count as studied.", tableName: "Certificates",
            comment: "Note under the minimum study requirement")
        ) {
          RowSymbol("circle.lefthalf.filled")
        }
        ListRow(
          Text(
            "Win the required challenges", tableName: "Certificates",
            comment: "Challenge requirement to earn a certificate")
        ) {
          RowSymbol("trophy")
        }
      }
    }
    .bottomBar {
      Button {
        router.sheet = nil
        router.showRoot(of: .today)
      } label: {
        Text(
          "Continue learning", tableName: "Certificates",
          comment: "Goes to Today from the empty certificates page")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }
}
