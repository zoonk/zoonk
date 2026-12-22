import com.zoonk.buildlogic.GenerateTranslations

plugins {
    id("zoonk.android.library")
}

android {
    // The app's original namespace, so every `com.zoonk.android.R` reference reads these resources.
    namespace = "com.zoonk.android"
}

androidComponents {
    onVariants { variant ->
        val repository = isolated.rootProject.projectDirectory.dir("../..")
        val i18n = repository.dir("packages/i18n")

        val generate =
            tasks.register<GenerateTranslations>("generate${variant.name.replaceFirstChar { it.uppercase() }}Translations") {
                generator = i18n.file("src/native/generate.ts")
                strict = variant.buildType != "debug"
                sources.from(
                    fileTree("src/main/res/values") { include("strings*.xml") },
                    listOf("apps/main", "apps/api", "packages/learn", "packages/player", "packages/i18n").map {
                        fileTree(repository.dir("$it/messages")) { include("*.po") }
                    },
                    fileTree(i18n.dir("src")) { include("native/*.ts", "translations/*.ts") },
                    i18n.file("package.json"),
                    repository.file("packages/utils/src/locale.ts"),
                    repository.file("pnpm-workspace.yaml"),
                )
            }

        variant.sources.res?.addGeneratedSourceDirectory(generate, GenerateTranslations::output)
    }
}
