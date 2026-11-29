import Foundation

/// Replaces the generated `CodeLanguageCatalog` (`typeOverrides` in
/// `openapi-generator-config.yaml`): core's programming languages, each with the names writers put
/// after a fence's backticks and the syntax profile that colors it. Unknown keys are ignored and an
/// entry that doesn't decode is skipped, so a newer server never breaks an older build's coloring.
public struct CodeLanguageCatalog: Codable, Hashable, Sendable {
  public struct Language: Codable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let aliases: [String]
    public let syntax: SyntaxProfile

    public init(id: String, name: String, aliases: [String], syntax: SyntaxProfile) {
      self.id = id
      self.name = name
      self.aliases = aliases
      self.syntax = syntax
    }
  }

  /// Core's `SyntaxProfile`.
  public struct SyntaxProfile: Codable, Hashable, Sendable {
    public struct BlockComment: Codable, Hashable, Sendable {
      public let open: String
      public let close: String

      public init(open: String, close: String) {
        self.open = open
        self.close = close
      }
    }

    public struct StringForm: Codable, Hashable, Sendable {
      public let open: String
      public let close: String
      /// `backslash` or `double`; any other value escapes nothing, as on the web.
      public let escape: String?
      public let multiline: Bool?
      public let prefixes: [String]?

      public init(
        open: String, close: String, escape: String? = nil, multiline: Bool? = nil,
        prefixes: [String]? = nil
      ) {
        self.open = open
        self.close = close
        self.escape = escape
        self.multiline = multiline
        self.prefixes = prefixes
      }
    }

    public let blockComments: [BlockComment]
    public let builtins: [String]
    public let ignoreCase: Bool
    public let keywords: [String]
    public let lineComments: [String]
    /// Scanner behaviors that change token boundaries. A tokenizer that doesn't know one colors the
    /// profile plain.
    public let requires: [String]
    public let strings: [StringForm]

    public init(
      blockComments: [BlockComment] = [], builtins: [String] = [], ignoreCase: Bool = false,
      keywords: [String] = [], lineComments: [String] = [], requires: [String] = [],
      strings: [StringForm] = []
    ) {
      self.blockComments = blockComments
      self.builtins = builtins
      self.ignoreCase = ignoreCase
      self.keywords = keywords
      self.lineComments = lineComments
      self.requires = requires
      self.strings = strings
    }
  }

  public let languages: [Language]

  public init(languages: [Language]) {
    self.languages = languages
  }

  private enum CodingKeys: String, CodingKey {
    case languages
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    languages = try container.decode([Lossy<Language>].self, forKey: .languages)
      .compactMap(\.value)
  }

  /// The catalog this build shipped with (`pnpm openapi:generate` writes it), so code colors at
  /// once and offline.
  public static let bundled: CodeLanguageCatalog = {
    guard
      let url = Bundle.module.url(forResource: "code-languages", withExtension: "json"),
      let data = try? Data(contentsOf: url),
      let catalog = try? JSONDecoder().decode(CodeLanguageCatalog.self, from: data)
    else {
      return CodeLanguageCatalog(languages: [])
    }

    return catalog
  }()
}

private struct Lossy<Value: Decodable>: Decodable {
  let value: Value?

  init(from decoder: any Decoder) throws {
    value = try? Value(from: decoder)
  }
}

/// Sent on a code runner or tracer step beside `content`: what the server knows about the step's
/// language, so a language this build has never seen still shows its name and runs.
public struct CodeLanguageDescriptor: Codable, Hashable, Sendable {
  public let name: String
  public let fileName: String
  public let runsOnDevice: Bool

  public init(name: String, fileName: String, runsOnDevice: Bool) {
    self.name = name
    self.fileName = fileName
    self.runsOnDevice = runsOnDevice
  }
}
