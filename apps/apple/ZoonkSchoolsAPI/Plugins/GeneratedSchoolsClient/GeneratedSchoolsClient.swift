import Foundation
import PackagePlugin

/// Xcode lists a package's sources before the scheme's pre-action writes `Generated`, so the client
/// compiles from copies Xcode lists when it plans the build, after the pre-action.
@main
struct GeneratedSchoolsClient: BuildToolPlugin {
  func createBuildCommands(context: PluginContext, target: Target) throws -> [Command] {
    let generated = context.package.directoryURL.appending(path: "Generated")
    let names = (try? FileManager.default.contentsOfDirectory(atPath: generated.path)) ?? []
    let sources = names.filter { $0.hasSuffix(".swift") }.sorted()

    guard !sources.isEmpty else {
      throw GeneratedSchoolsClientMissing()
    }

    return sources.map { name in
      let input = generated.appending(path: name)
      let output = context.pluginWorkDirectoryURL.appending(path: name)

      return .buildCommand(
        displayName: "Copy generated \(name)",
        executable: URL(fileURLWithPath: "/bin/cp"),
        arguments: ["-p", input.path, output.path],
        inputFiles: [input],
        outputFiles: [output]
      )
    }
  }
}

struct GeneratedSchoolsClientMissing: Error, CustomStringConvertible {
  let description =
    "The generated API client is missing. Run `make -C apps/apple api-client`, or build the ZoonkSchool scheme, whose pre-action generates it."
}
