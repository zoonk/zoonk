import com.zoonk.buildlogic.fixturePath
import org.openapitools.generator.gradle.plugin.tasks.GenerateTask

plugins {
    id("zoonk.jvm.library")
    alias(libs.plugins.kotlin.serialization)
    // Only its task is registered: applying the plugin (7.28.0) calls Gradle's deprecated `Configuration.setVisible`.
    alias(libs.plugins.openapi.generator) apply false
}

kotlin {
    compilerOptions {
        // The generated code calls deprecated JDK constructors (URL(String)).
        allWarningsAsErrors.set(false)
    }
}

val inlineVisuals =
    mapOf(
        "ItemSet_visual" to "ItemSetVisual",
        "MistakeSnapshot_visual" to "MistakeSnapshotVisual",
        "PlayableLibraryStepCheck_content_visual" to "CheckStepVisual",
        "PlayableLibraryStepExplanation_content_visual" to "ExplanationStepVisual",
        "PlayableLibraryStepHookContentGuess_visual" to "GuessHookVisual",
        "PlayableLibraryStepHookContentText_visual" to "TextHookVisual",
        "PlayableLibraryStepTypedAnswer_content_visual" to "TypedAnswerStepVisual",
        "PlayableLibraryStepWorkedExample_content_visual" to "WorkedExampleStepVisual",
    )

val projectedContract = "build/contract/openapi.json"

// The shared contract with the hints this generator needs, which `apps/api/contract/project.mts` adds. Relative paths, so
// every checkout shares the cached result.
val projectContract =
    tasks.register<Exec>("projectContract") {
        val contract = isolated.rootProject.projectDirectory.dir("../api/contract")

        inputs
            .files(contract.asFileTree.matching { include("*.mts", "openapi.json") })
            .withPropertyName("contract")
            .withPathSensitivity(PathSensitivity.RELATIVE)
        outputs.file(projectedContract)
        outputs.cacheIf { true }
        commandLine("node", "../../api/contract/project.mts", "android", projectedContract)
    }

val openApiGenerate =
    tasks.register<GenerateTask>("openApiGenerate") {
        generatorName = "kotlin"
        library = "jvm-retrofit2"
        inputSpec = layout.file(projectContract.map { it.outputs.files.singleFile })
        outputDir = layout.buildDirectory.dir("generated/openapi")
        templateDir = layout.projectDirectory.dir("templates")
        packageName = "com.zoonk.api"
        // The contract marks base64 strings with `contentEncoding`, a 3.1 keyword the 3.0 validator
        // rejects and the generator ignores.
        skipValidateSpec = true
        configOptions =
            mapOf(
                "serializationLibrary" to "kotlinx_serialization",
                "useCoroutines" to "true",
                "generateOneOfAnyOfWrappers" to "true",
                "dateLibrary" to "kotlinx-datetime",
                // An enum value is named `context`, a Kotlin soft keyword.
                "enumPropertyNaming" to "UPPERCASE",
                "enumUnknownDefaultCase" to "true",
            )
        // The contract's integers have no format, and epoch milliseconds (`readAt`) overflow an Int. An
        // empty object (some language exercises' `content`) would be `kotlin.Any`, which can't decode.
        typeMappings = mapOf("AnyType" to "JsonElement", "object" to "JsonElement", "integer" to "kotlin.Long", "number" to "kotlin.Double")
        importMappings = mapOf("JsonElement" to "kotlinx.serialization.json.JsonElement")
        // Unions of JSON values the generator can't express; a new one fails compilation, so add it here.
        schemaMappings =
            listOf(
                // The learner's own copy of their data, saved as the API wrote it: a model would drop what's newer than the build.
                "AccountDataExport",
                // Its `level` is null for a quick test and absent to ask it in the setup, which the model can't tell apart.
                "CourseGoalStartInput",
                "ExamTopicFrequency",
                // Its `targetRegion: null` clears a language goal's country, which the model can't tell from absent.
                "GoalUpdateInput",
                // Its explicit nulls mean "clear it" (no active goal), which the model can't tell from absent.
                "LearningProfileUpdate",
                "MeDeletion",
                "PronunciationAnswerRequest",
                "SpokenAnswerRequest",
                // A placement question's union with its set, which the generator flattens into its last variant: every known format fails.
                "TestOutQuestion",
                "__schema0",
                "__schema1",
                // TutorActivity accepts unknown templates, including the table and worked steps alongside it. Read the tag first.
                "TutorFigureContent",
                // The app reads a visual itself, so a kind it doesn't know yet draws nothing instead of failing the response.
                "LessonVisual",
                *inlineVisuals.values.toTypedArray(),
            ).associateWith { "kotlinx.serialization.json.JsonElement" } +
            // A new reason still means outside the plan; the UI gives it the plain label.
            mapOf("NotPlannedReason" to "kotlin.String")
        // The generator maps an inline schema only once it has a name.
        inlineSchemaNameMappings = inlineVisuals
        // The plugin passes its own supporting-file list, which skips any ignore file; the app builds its
        // own client, so only the serializers the models use are listed.
        globalProperties =
            mapOf(
                "apis" to "",
                "models" to "",
                "supportingFiles" to
                    listOf(
                        "AtomicBooleanAdapter.kt",
                        "AtomicIntegerAdapter.kt",
                        "AtomicLongAdapter.kt",
                        "BigDecimalAdapter.kt",
                        "BigIntegerAdapter.kt",
                        "CollectionFormats.kt",
                        "Serializer.kt",
                        "StringBuilderAdapter.kt",
                        "URIAdapter.kt",
                        "URLAdapter.kt",
                        "UUIDAdapter.kt",
                    ).joinToString(","),
            )
        cleanupOutput = true
        generateApiDocumentation = false
        generateApiTests = false
        generateModelDocumentation = false
        generateModelTests = false
    }

// `pnpm openapi:generate` writes the code language catalog; the app ships it so code colors offline.
val bundleCatalogs =
    tasks.register<Sync>("bundleCatalogs") {
        from(layout.projectDirectory.file("code-languages.json")) { into("com/zoonk/api") }
        from(isolated.rootProject.projectDirectory.file("../../packages/core/src/library/activities/base-maps/generated/selectable.json")) {
            into("com/zoonk/api")
            rename { "map-regions.json" }
        }
        from(isolated.rootProject.projectDirectory.file("../../packages/player/src/listening/note-weights.json")) { into("com/zoonk/api") }
        into(layout.buildDirectory.dir("generated/catalogs"))
    }

sourceSets.main {
    kotlin.srcDir(openApiGenerate.map { it.outputDir.dir("src/main/kotlin") })
    resources.srcDir(bundleCatalogs)
}

val rootDir = isolated.rootProject.projectDirectory
val goalNextFixtures = rootDir.file("../../packages/core/fixtures/goal-next.json").asFile
val completionStories = rootDir.file("../../packages/core/fixtures/completion-stories.json").asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.goalNextFixtures", goalNextFixtures)
    fixturePath("zoonk.completionStories", completionStories)
    dependsOn(projectContract)
    fixturePath("zoonk.contract", file(projectedContract))
}

dependencies {
    api(libs.kotlinx.serialization.json)
    api(libs.kotlinx.datetime)
    api(libs.okhttp)
    api(libs.retrofit)
    implementation(libs.retrofit.converter.kotlinx.serialization)

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.okhttp.mockwebserver3)
}
