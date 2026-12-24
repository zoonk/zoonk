import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.api.artifacts.VersionCatalogsExtension
import org.gradle.api.provider.Property
import org.gradle.api.tasks.Exec
import org.gradle.api.tasks.PathSensitivity
import org.gradle.kotlin.dsl.apply
import org.gradle.kotlin.dsl.configure
import org.gradle.kotlin.dsl.create
import org.gradle.kotlin.dsl.dependencies
import org.gradle.kotlin.dsl.getByType
import org.gradle.kotlin.dsl.register
import org.jetbrains.kotlin.gradle.dsl.KotlinJvmProjectExtension
import org.openapitools.generator.gradle.plugin.tasks.GenerateTask

/** Which contract in `apps/api/contract` a client comes from, and the package its models go in. */
interface ApiClient {
    /** `learners` or `schools`, as `project.mts` names them. */
    val contract: Property<String>

    val packageName: Property<String>
}

/** A Kotlin client generated on build from one of our contracts; what's generated is neither committed nor formatted. */
class ApiClientConventionPlugin : Plugin<Project> {
    override fun apply(target: Project) {
        with(target) {
            apply(plugin = "zoonk.jvm.library")
            apply(plugin = "org.jetbrains.kotlin.plugin.serialization")
            val client = extensions.create<ApiClient>("apiClient")

            // The contract with the hints this generator needs, which `apps/api/contract/project.mts` adds. Relative paths, so
            // every checkout shares the cached result.
            val projectContract =
                tasks.register<Exec>("projectContract") {
                    val contracts = isolated.rootProject.projectDirectory.dir("../api/contract")
                    val from = client.contract.map { if (it == "learners") "openapi.json" else "$it-openapi.json" }

                    inputs
                        .files(contracts.asFileTree.matching { include("*.mts") }, from.map(contracts::file))
                        .withPropertyName("contract")
                        .withPathSensitivity(PathSensitivity.RELATIVE)
                    outputs.file(PROJECTED_CONTRACT)
                    outputs.cacheIf { true }
                    executable = "node"
                    val script =
                        contracts
                            .file("project.mts")
                            .asFile
                            .relativeTo(projectDir)
                            .path
                    argumentProviders.add { listOf(script, "android", PROJECTED_CONTRACT, client.contract.get()) }
                }

            val openApiGenerate =
                tasks.register<GenerateTask>("openApiGenerate") {
                    generatorName.set("kotlin")
                    library.set("jvm-retrofit2")
                    inputSpec.set(layout.file(projectContract.map { it.outputs.files.singleFile }))
                    outputDir.set(layout.buildDirectory.dir("generated/openapi"))
                    templateDir.set(isolated.rootProject.projectDirectory.dir("api/templates"))
                    packageName.set(client.packageName)
                    // The contract marks base64 strings with `contentEncoding`, a 3.1 keyword the 3.0 validator
                    // rejects and the generator ignores.
                    skipValidateSpec.set(true)
                    configOptions.set(
                        mapOf(
                            "serializationLibrary" to "kotlinx_serialization",
                            "useCoroutines" to "true",
                            "generateOneOfAnyOfWrappers" to "true",
                            "dateLibrary" to "kotlinx-datetime",
                            // An enum value is named `context`, a Kotlin soft keyword.
                            "enumPropertyNaming" to "UPPERCASE",
                            "enumUnknownDefaultCase" to "true",
                        ),
                    )
                    // The contract's integers have no format, and epoch milliseconds (`readAt`) overflow an Int. An
                    // empty object (some language exercises' `content`) would be `kotlin.Any`, which can't decode.
                    typeMappings.set(
                        mapOf(
                            "AnyType" to "JsonElement",
                            "object" to "JsonElement",
                            "integer" to "kotlin.Long",
                            "number" to "kotlin.Double",
                        ),
                    )
                    importMappings.set(
                        mapOf("JsonElement" to "kotlinx.serialization.json.JsonElement"),
                    )
                    // Unions of JSON values the generator can't express; a new one fails compilation, so add it here.
                    val untyped =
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
                    // A lesson is the same lesson at a school, and one player reads both: its types are the learners' client's.
                    schemaMappings.set(
                        client.contract.map { contract ->
                            if (contract == "schools") untyped + LESSON.associateWith { "com.zoonk.api.models.$it" } else untyped
                        },
                    )
                    // The generator maps an inline schema only once it has a name.
                    inlineSchemaNameMappings.set(inlineVisuals)
                    // The plugin passes its own supporting-file list, which skips any ignore file; the app builds its
                    // own client, so only the serializers the models use are listed.
                    globalProperties.set(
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
                        ),
                    )
                    cleanupOutput.set(true)
                    generateApiDocumentation.set(false)
                    generateApiTests.set(false)
                    generateModelDocumentation.set(false)
                    generateModelTests.set(false)
                }

            extensions.configure<KotlinJvmProjectExtension> {
                // The generated code calls deprecated JDK constructors (URL(String)).
                compilerOptions.allWarningsAsErrors.set(false)
                sourceSets.named("main") { kotlin.srcDir(openApiGenerate.map { it.outputDir.dir("src/main/kotlin") }) }
            }

            val libs = extensions.getByType<VersionCatalogsExtension>().named("libs")

            dependencies {
                listOf("kotlinx-serialization-json", "kotlinx-datetime", "okhttp", "retrofit").forEach {
                    "api"(libs.findLibrary(it).get())
                }
            }
        }
    }

    private companion object {
        const val PROJECTED_CONTRACT = "build/contract/openapi.json"

        /** What the shared player takes and gives back. */
        val LESSON =
            listOf(
                "AppliedFigure",
                "LessonClockInput",
                "LessonMap",
                "LessonPlace",
                "LessonStepAnswer",
                "LessonStepCheckResult",
                "LibraryLessonRunAnswer",
                "PlayableLibraryStep",
            )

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
    }
}
