import SwiftUI

private struct RoleDate {
  var year: String
  var month: Int
  init(_ date: PeopleSchema.ProfileDate?) {
    year = date.map { String($0.year) } ?? ""
    month = date?.month ?? 0
  }
  var number: Int? { Int(year) }
  var selectedMonth: Int? { month == 0 ? nil : month }
  var valid: Bool {
    year.isEmpty ? month == 0 : year.count == 4 && (1900...2100).contains(number ?? 0)
  }
}

struct MonthChoice: View {
  @Binding var month: Int
  var body: some View {
    Picker(selection: $month) {
      Text("Month", tableName: "People", comment: "A month not yet chosen.").tag(0)
      ForEach(1...12, id: \.self) { number in
        Text(verbatim: Calendar.current.standaloneMonthSymbols[number - 1]).tag(number)
      }
    } label: {
      Text("Month", tableName: "People")
    }.labelsHidden()
  }
}

private struct RoleDateField: View {
  let title: Text
  @Binding var date: RoleDate
  var ongoing = false
  @ScaledMetric private var rowHeight = 36.0
  var body: some View {
    Section {
      Group {
        if ongoing {
          Text(
            "Now", tableName: "People",
            comment: "In the place of a job's end, while somebody still has it."
          ).foregroundStyle(.mutedForeground)
        } else {
          AccessibilityStack(spacing: 10) {
            MonthChoice(month: $date.month)
            TextField(text: $date.year) {
              Text("Year", tableName: "People", comment: "A four-digit year.")
            }.keyboardType(.numberPad)
          }
        }
      }.frame(minHeight: rowHeight)
    } header: {
      title
    }
  }
}

struct RoleEditor: View {
  @Environment(PeopleStore.self) private var store
  @Environment(BrandsStore.self) private var brands
  @State private var request = PageSave()
  @State private var title: String
  @State private var place: String
  @State private var line: String
  @State private var pickedCurrent: Bool?
  @State private var hadCurrentJob: Bool
  @State private var start: RoleDate
  @State private var end: RoleDate
  @State private var picked: Brand?
  @State private var organization: String?
  @State private var rowID = UUID().uuidString.lowercased()
  let page: OwnPage
  @State private var school: Bool
  let id: String?
  private var role: PeopleSchema.OwnRole? { page.roles.first { $0.id == id } }
  init(page: OwnPage, school: Bool, id: String?) {
    self.page = page
    _school = State(initialValue: school)
    self.id = id
    let role = page.roles.first { $0.id == id }
    let company = id.flatMap(page.rolePlace)
    _title = State(initialValue: role?.title ?? "")
    _place = State(initialValue: role?.placeName ?? "")
    _line = State(initialValue: role?.line ?? "")
    _pickedCurrent = State(initialValue: role?.isCurrent)
    _hadCurrentJob = State(
      initialValue: page.experience.contains { place in
        place.kind == .work && place.roles.contains(where: \.isCurrent)
      })
    _start = State(initialValue: RoleDate(role?.started?.value1))
    _end = State(initialValue: RoleDate(role?.ended?.value1))
    _picked = State(initialValue: company?.brand?.value1.mark)
    _organization = State(initialValue: role?.organizationId)
  }

  private var current: Bool { pickedCurrent ?? (!school && !hadCurrentJob) }
  private var reversed: Bool {
    guard !current, let first = start.number, let last = end.number else { return false }
    return first * 12 + (start.selectedMonth ?? 1) > last * 12 + (end.selectedMonth ?? 12)
  }
  private var ready: Bool {
    !title.pageWords.isEmpty && !place.pageWords.isEmpty && title.utf16.count <= 100
      && place.utf16.count <= 120 && line.utf16.count <= 400 && start.valid
      && (current || end.valid) && !reversed
  }
  private var heading: Text {
    if school {
      return id == nil
        ? Text("Add a school", tableName: "People")
        : Text("Edit school", tableName: "People", comment: "Change your education.")
    }
    return id == nil
      ? Text("Add your work", tableName: "People")
      : Text("Edit job", tableName: "People", comment: "Change a job on your page.")
  }

  var body: some View {
    PageFields(
      title: heading, request: request, ready: ready, removal: id.map(PageEdit.removeRole),
      save: save
    ) {
      if id == nil {
        Picker(selection: $school) {
          Text(
            "Work", tableName: "People",
            comment: "One of two kinds of thing to add: somewhere they worked."
          ).tag(false)
          Text("School", tableName: "People").tag(true)
        } label: {
          Text("Experience", tableName: "People")
        }.pickerStyle(.segmented)
      }
      PageField(
        title: school
          ? Text("What you studied", tableName: "People", comment: "A course or degree.")
          : Text(
            "Job title", tableName: "People",
            comment: "[own-job] The field for the title of a job somebody has or had."),
        value: $title,
        limit: 100, issue: request.issue)
      company
      RoleDateField(
        title: Text("Start date", tableName: "People", comment: "When you started."), date: $start)
      RoleDateField(
        title: Text("End date", tableName: "People", comment: "When you finished."), date: $end,
        ongoing: current)
      if reversed {
        Text(
          "This ends before it starts.", tableName: "People", comment: "Invalid dates for a job."
        ).foregroundStyle(.destructiveText)
      }
      Toggle(isOn: Binding(get: { current }, set: { pickedCurrent = $0 })) {
        if school {
          Text("I study here now", tableName: "People", comment: "An ongoing education.")
        } else {
          Text("I work here now", tableName: "People", comment: "Your current job.")
        }
      }
      PageField(
        title: school
          ? Text("More about it", tableName: "People", comment: "Additional details.")
          : current
            ? Text("What you do there", tableName: "People", comment: "What your work involves.")
            : Text("What you did there", tableName: "People", comment: "What a past job involved."),
        value: $line, limit: 400, issue: request.issue, long: true)
      if let role {
        PageSwitch(role.id, shown: role.isShown, section: .roles, switches: request.switches)
        if organization == role.organizationId && !school {
          WorkProof(role: role, company: place, request: request)
        }
      }
    }
  }

  private var company: some View {
    Section {
      if let picked {
        HStack {
          CompanyMark(picked)
          Text(verbatim: picked.name)
        }
        Button {
          self.picked = nil
          organization = nil
        } label: {
          if school {
            Text(
              "Not this school", tableName: "People",
              comment: "Unlink a school and keep the entered name.")
          } else {
            Text(
              "Not this company", tableName: "People",
              comment: "Unlink a company and keep the entered name.")
          }
        }
      } else {
        LabeledTextField(
          text: Binding(
            get: { place },
            set: {
              place = $0
              organization = nil
            }), prompt: Text(verbatim: "")
        ) { placeLabel }
        .task(id: place.pageWords) {
          let words = place.pageWords
          guard !words.isEmpty else { return }
          do { try await Task.sleep(for: .milliseconds(250)) } catch { return }
          await brands.suggestions(words).load()
        }
        if !place.pageWords.isEmpty, let matches = brands.suggestions(place.pageWords).value {
          ForEach(matches) { match in
            Button {
              place = match.name
              organization = match.id
              picked = match
            } label: {
              HStack {
                CompanyMark(match, size: 32)
                VStack(alignment: .leading) {
                  Text(verbatim: match.name)
                  if let domain = match.domain {
                    Text(verbatim: domain).typeStyle(.meta).foregroundStyle(.mutedForeground)
                  }
                }
              }
            }.tint(.primary)
          }
        }
      }
    } header: {
      placeLabel
    }
  }

  private var placeLabel: Text {
    school
      ? Text("School", tableName: "People", comment: "Name of your school.")
      : Text("Company", tableName: "People", comment: "Name of your workplace.")
  }

  private func save() async -> PageIssue? {
    let role = PeopleSchema.NewPageRole(
      ended: current ? nil : end.number.map { .init(month: end.selectedMonth, year: $0) },
      isCurrent: current, kind: school ? .school : .work, line: line.pageWords,
      organizationId: organization, placeName: place.pageWords,
      started: start.number.map { .init(month: start.selectedMonth, year: $0) },
      title: title.pageWords, id: rowID)
    guard let id else { return await store.save(.addRole(role)) }
    guard let changes = try? PracticeJSON.recode(role, as: PeopleSchema.PageRoleInput.self) else {
      return .failed
    }
    return await store.save(.saveRole(id, changes))
  }
}

private struct WorkProof: View {
  @Environment(PeopleStore.self) private var store
  let role: PeopleSchema.OwnRole
  let company: String
  let request: PageSave
  @State private var email = ""
  @State private var sent: String?
  @State private var code = ""
  var body: some View {
    Section {
      if role.isConfirmed {
        Label {
          Text(
            "Confirmed by \(company)", tableName: "People",
            comment: "This company confirmed the job.")
        } icon: {
          VerifiedMark()
        }
      }
      if role.isEmailProved {
        Text(
          "Proved with your work email", tableName: "People",
          comment: "A work email confirmed this job.")
      }
      if !role.isConfirmed && !role.isEmailProved, let domain = role.companyDomain {
        Text(
          "Appear on \(company)’s page", tableName: "People",
          comment: "A work email lets someone appear on the company’s page."
        )
        .typeStyle(.rowTitle)
        if let sent {
          Text(
            "Enter the code we sent to \(email)", tableName: "People",
            comment: "Verify your work email.")
          TextField(text: $code) {
            Text("Code", tableName: "People", comment: "Email verification code.")
          }
          .keyboardType(.numberPad).textContentType(.oneTimeCode)
          .onChange(of: code) {
            if code.count == 6 {
              request.visit.run {
                await store.save(
                  .prove(role.id, .init(code: code, email: email.pageWords, id: sent)))
              } then: { issue in
                if issue != nil { code = "" }
              }
            }
          }
          Button {
            self.sent = nil
            request.visit.outcome = nil
            code = ""
          } label: {
            Text("Use another address", tableName: "People", comment: "Change the work email.")
          }
        } else {
          Text(
            "We’ll email a code to your work address.", tableName: "People",
            comment: "Confirm your job by email.")
          TextField(text: $email, prompt: Text(verbatim: "you@" + domain)) {
            Text("Work email", tableName: "People", comment: "Your address at the company.")
          }
          .keyboardType(.emailAddress).autocorrectionDisabled().textInputAutocapitalization(.never)
          Button {
            request.run {
              switch await store.sendCode(email: email.pageWords, role: role.id) {
              case .success(let id):
                sent = id
                return nil
              case .failure(let issue): return issue
              }
            }
          } label: {
            Text("Send code", tableName: "People", comment: "Send a verification code.")
          }.disabled(email.pageWords.isEmpty)
        }
      }
    }
  }
}
