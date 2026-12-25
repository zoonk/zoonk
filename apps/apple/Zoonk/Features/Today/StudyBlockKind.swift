import Foundation

enum StudyBlockKind: String, Codable, Sendable {
  case checkpoint
  case learn
  case practice
  case produce
  case review
}
