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

/// Main's empty page: the certificate each goal will earn, drawn with the learner's name still to
/// come, over how much of its plan is done. The goals arrive after the page.
private struct EmptyCertificates: View {
  @Environment(AppRouter.self) private var router
  @Environment(CertificatesStore.self) private var store

  var body: some View {
    ZoonkList {
      CertificatesHeader()

      if let upNext = store.upNext.value, !upNext.isEmpty {
        ForEach(upNext) { goal in
          Section {
            NextCertificate(goal: goal)
              .listRowBackground(Color.clear)
              .listRowSeparator(.hidden)
          }
        }
      } else if store.upNext.state.hasContent {
        Section {
          ContentUnavailableView {
            Label {
              Text("No certificates yet", tableName: "Certificates")
            } icon: {
              Image(systemName: "rosette")
            }
          }
          .listRowBackground(Color.clear)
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
    // The list too, so pull to refresh also brings back goals that failed to load.
    .loads(store.list, store.upNext)
  }
}

/// Main's `NextCertificate`: the sheet a goal earns, then its plan's share done large, the day the
/// plan finishes and a meter. A begun plan reads at least 1%, so its meter shows a sliver.
private struct NextCertificate: View {
  let goal: CertificateUpNext

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      AheadCertificate(title: goal.displayName)

      if let progress = goal.progress {
        let shown = progress > 0 ? max(progress, 0.01) : 0

        VStack(alignment: .leading, spacing: 12) {
          HStack(alignment: .lastTextBaseline, spacing: 12) {
            BigQuantity(
              String(
                localized: "\(wholePercent(shown * 100)) of your plan", table: "Certificates",
                comment:
                  "Under the certificate a learner is working toward: how much of their plan is done, such as “12% of your plan”."
              ))

            Spacer(minLength: 0)

            if let endDate = goal.endDate {
              Text(PlanDate.format(endDate, .row, today: "", year: .always))
                .typeStyle(.data)
                .foregroundStyle(.mutedForeground)
            }
          }

          Meter(value: shown, fill: .success, height: 8)
            .accessibilityHidden(true)
        }
        .accessibilityElement(children: .combine)
      }
    }
  }
}

/// A certificate still ahead: the sheet with the goal's name and blank lines where the learner's
/// name and the date will print.
private struct AheadCertificate: View {
  let title: String

  @ScaledMetric(relativeTo: .body) private var lineWidth = 120.0

  var body: some View {
    let sheet = RoundedRectangle(cornerRadius: Radius.md, style: .continuous)

    VStack(spacing: 12) {
      Image(systemName: "rosette")
        .typeStyle(.readout)
        .foregroundStyle(.mutedForeground)

      Text(title)
        .typeStyle(.section)
        .foregroundStyle(Color(.foreground))
        .multilineTextAlignment(.center)
        .lineLimit(2)

      VStack(spacing: 8) {
        Capsule().fill(Color.surface3).frame(width: lineWidth, height: 4)
        Capsule().fill(Color.surface3).frame(width: lineWidth * 0.6, height: 4)
      }
    }
    .padding(24)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .aspectRatio(CertificateFacts.aspectRatio, contentMode: .fit)
    .background(Color(.ground), in: sheet)
    .overlay(sheet.strokeBorder(Color.border))
    .padding(12)
    .background(Color.muted, in: .rect(cornerRadius: Radius.lg, style: .continuous))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(title))
  }
}
