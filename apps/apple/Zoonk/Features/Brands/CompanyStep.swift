import SwiftUI

/// One step on a company's page: the company at the top, one title, then what the step says.
struct CompanyStepList<Content: View>: View {
  let title: String
  let company: Brand?
  @ViewBuilder let content: Content

  var body: some View {
    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 20) {
          if let company {
            CompanyLine(company: company)
          }

          PageHeader(title)
        }
        .listRowSeparator(.hidden)
        .listBlock()
      }

      content
    }
  }
}

/// A company's mark and name, over a step about it.
struct CompanyLine: View {
  let company: Brand

  var body: some View {
    HStack(spacing: 10) {
      CompanyMark(company, size: 28)

      Text(verbatim: company.name)
        .typeStyle(.rowTitle.weight(.semibold))
        .foregroundStyle(Color(.foreground))
        .fixedSize(horizontal: false, vertical: true)
    }
  }
}

/// Main's `Fact`: a quiet name over what it is.
struct FactRow: View {
  let label: Text
  /// Nil while it's worked out.
  let value: Text?

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      label
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)

      if let value {
        value
          .typeStyle(.reading.weight(.medium))
          .foregroundStyle(Color(.foreground))
      } else {
        Text(verbatim: "What we saw in what was sent")
          .typeStyle(.reading)
          .redacted(reason: .placeholder)
          .accessibilityHidden(true)
      }
    }
    .accessibilityElement(children: .combine)
  }
}

extension GoalError {
  /// What a company's bar says. An account the person doesn't have yet is their next step, which the
  /// button beside it takes, so it isn't drawn as a failure.
  @MainActor var companyNote: BarNote {
    BarNote(
      message, tone: needsAccount ? .status : .failure, reports: isFailure ? .change : nil)
  }
}

/// A company's page, a job of its or a request to it didn't load.
struct BrandPageFailure: View {
  let retry: () async -> Void

  var body: some View {
    PageLoadFailure {
      Label {
        Text("This page didn’t load", tableName: "Brands", comment: "One brand's page didn't load")
      } icon: {
        Image(systemName: "wifi.exclamationmark")
      }
    } description: {
      Text("Check your connection and try again.", tableName: "Brands")
    } retry: {
      await retry()
    }
  }
}
