package com.zoonk.android.feature.activities.code

import com.zoonk.api.models.PlayableLibraryStepAnyOfContentOneOf18FieldsTablesInner
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonPrimitive

/**
 * The interpreters this build ships in its sandbox page ([CodeSandbox]), by core's id, with the name a learner knows each
 * by and core's `PROGRAM_TIME_LIMIT_MS`, where the page stops a run.
 */
@Serializable
enum class SandboxLanguage(
    val displayName: String,
    val timeLimitSeconds: Int,
) {
    @SerialName("javascript")
    JavaScript("JavaScript", 3),

    @SerialName("python")
    Python("Python", 5),

    @SerialName("sql")
    Sql("SQLite", 3),
    ;

    val id: String get() = SandboxLanguage.serializer().descriptor.getElementName(ordinal)

    companion object {
        /** The code runner's own interpreter for core's [id]; the SQL playground runs queries, not programs. */
        fun forProgram(id: String): SandboxLanguage? = listOf(JavaScript, Python).firstOrNull { it.id == id }
    }
}

/**
 * A code runner's language: core's [id], which a run sends; the [name] the learner knows it by; the file its program is
 * called when the step names none; and the app's own [interpreter] for it, or null when our servers run it ([CodeRuns]).
 */
data class ProgramLanguage(
    val id: String,
    val name: String,
    val fileName: String?,
    val interpreter: SandboxLanguage?,
) {
    companion object {
        /**
         * What the step's [descriptor] says, or for a step without one, the [catalog]'s name and the app's interpreter when
         * it has one. A device language this build has no interpreter for goes to our servers, which say whether they run it.
         */
        fun of(
            id: String,
            descriptor: CodeLanguageDescriptor?,
            catalog: CodeLanguages,
        ) = ProgramLanguage(
            id = id,
            name = descriptor?.name ?: catalog.find(id)?.name ?: id,
            fileName = descriptor?.fileName,
            interpreter = SandboxLanguage.forProgram(id)?.takeIf { descriptor?.runsOnDevice != false },
        )
    }
}

/** Core's `MAX_CODE_BYTES`: the largest program, in UTF-8 bytes, that our servers run. */
const val MAX_CODE_BYTES = 65_536

/** Core's `isCodeTooLong`: our servers refuse a program over [MAX_CODE_BYTES], so it isn't sent. */
fun isCodeTooLong(code: String): Boolean = code.encodeToByteArray().size > MAX_CODE_BYTES

/** [runId] names a run on our servers, whose output the step's check reads from the server rather than the answer. */
@Serializable
data class ProgramRun(
    val error: ProgramError?,
    val errorOutput: String,
    val output: String,
    val stop: ProgramStop,
    val runId: String? = null,
) {
    companion object {
        val Unavailable = ProgramRun(error = null, errorOutput = "", output = "", stop = ProgramStop.Unavailable)

        /** A run known only by what it printed, like one restored from the learner's answer. */
        fun printed(output: String) = ProgramRun(error = null, errorOutput = "", output = output, stop = ProgramStop.Done)
    }
}

@Serializable
data class ProgramError(
    val line: Int?,
    val message: String,
)

@Serializable
enum class ProgramStop {
    @SerialName("done")
    Done,

    @SerialName("error")
    Error,

    @SerialName("timeout")
    Timeout,

    @SerialName("tooMuchOutput")
    TooMuchOutput,

    @SerialName("unavailable")
    Unavailable,
}

typealias SqlTable = PlayableLibraryStepAnyOfContentOneOf18FieldsTablesInner

@Serializable
sealed interface QueryRun {
    @Serializable
    @SerialName("done")
    data class Done(
        val result: QueryResult,
    ) : QueryRun

    @Serializable
    @SerialName("error")
    data class Error(
        val message: String,
    ) : QueryRun

    @Serializable
    @SerialName("timeout")
    data object Timeout : QueryRun

    @Serializable
    @SerialName("tooManyRows")
    data object TooManyRows : QueryRun

    @Serializable
    @SerialName("unavailable")
    data object Unavailable : QueryRun
}

@Serializable
data class QueryResult(
    val columns: List<String>,
    val rows: List<List<JsonPrimitive>>,
)

@Serializable
sealed interface RegexTest {
    @Serializable
    @SerialName("empty")
    data object Empty : RegexTest

    /** Doesn't compile, could backtrack for exponential time (core's `compileSafeRegex`), or ran past the sandbox's time limit. */
    @Serializable
    @SerialName("invalid")
    data object Invalid : RegexTest

    @Serializable
    @SerialName("tested")
    data class Tested(
        val shouldMatch: List<SampleResult>,
        val shouldNotMatch: List<SampleResult>,
    ) : RegexTest

    @Serializable
    @SerialName("unavailable")
    data object Unavailable : RegexTest
}

/** [match] indexes [sample]'s UTF-16 units, like Kotlin strings. */
@Serializable
data class SampleResult(
    val match: SampleMatch?,
    val passes: Boolean,
    val sample: String,
)

@Serializable
data class SampleMatch(
    val start: Int,
    val end: Int,
)
