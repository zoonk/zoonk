import SwiftUI

/// Main's "Companies" in Privacy: who sees the learner, each with the way to stop. Nothing shows
/// without one.
struct SharedCompanies: View {
  @Environment(BrandsStore.self) private var store
  @State private var asking: Brand.ID?
  @State private var stoppingID: Brand.ID?
  @State private var stopping = VisitRequest<Bool>()

  var body: some View {
    if let companies = store.sharing.value {
      Section {
        ForEach(companies) { company in
          row(company)
        }
      } header: {
        SectionTitle(
          Text(
            "Companies", tableName: "Settings",
            comment: "Privacy section with the companies the learner shares their details with"))
      }
      .saveFailedAlert(
        isPresented: Binding(
          get: { stopping.outcome == false }, set: { if !$0 { stopping.outcome = nil } })
      )
      .onVisitEnd { stopping.leave() }
    }
  }

  private func row(_ company: Brand) -> some View {
    AccessibilityStack(spacing: 12, stackedSpacing: 8) {
      ListRow(Text(verbatim: company.name)) {
        CompanyMark(company)
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      BusyButton(isBusy: stopping.isRunning && stoppingID == company.id) {
        asking = company.id
      } label: {
        stopTitle
      }
      .buttonStyle(.outline)
      .controlSize(.small)
      .disabled(stopping.isRunning && stoppingID != company.id)
      .accessibilityLabel(
        Text(
          "Stop sharing with \(company.name)", tableName: "Settings",
          comment: "What screen readers say for Stop sharing, naming the company.")
      )
      .accessibilityInputLabels([stopTitle])
      .confirmationDialog(
        Text("Stop sharing with \(company.name)?", tableName: "Settings"),
        isPresented: Binding(
          get: { asking == company.id }, set: { if !$0, asking == company.id { asking = nil } }),
        titleVisibility: .visible
      ) {
        Button {
          stop(company)
        } label: {
          stopTitle
        }
      } message: {
        Text(
          "\(company.name) no longer sees you. You keep your plans on zoonk.com.",
          tableName: "Settings",
          comment: "Asked before someone stops sharing their details with a company.")
      }
    }
    .rowInsets(.all, 8)
  }

  private var stopTitle: Text {
    Text(
      "Stop sharing", tableName: "Settings",
      comment: "The button that stops a company from seeing the learner")
  }

  private func stop(_ company: Brand) {
    stoppingID = company.id
    stopping.run { [store] in
      switch await store.stopSharing(company.id) {
      case .done: true
      case .failed: false
      case .obsolete: nil
      }
    }
  }
}
