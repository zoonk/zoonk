package com.zoonk.android.feature.activities.code

import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.api.models.LessonStepAnswerActivityAnswerOutput
import com.zoonk.api.models.LessonStepAnswerActivityAnswerPattern
import com.zoonk.api.models.LessonStepAnswerActivityAnswerRevealed
import com.zoonk.api.models.LessonStepAnswerActivityAnswerRows
import java.util.UUID
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerOutputValue as OutputAnswerValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerPatternValue as PatternAnswerValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerRevealedValue as RevealedAnswerValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerRowsValue as RowsAnswerValue

/** [runId] names the run on our servers that printed [output], whose output the check reads there. */
fun outputAnswer(
    output: String,
    runId: String? = null,
    source: String? = null,
): ActivityAnswer =
    OutputAnswerValue(
        LessonStepAnswerActivityAnswerOutput(
            LessonStepAnswerActivityAnswerOutput.Kind.OUTPUT,
            output,
            runId?.let(UUID::fromString),
            source,
        ),
    )

val ActivityAnswer?.source: String? get() = (this as? OutputAnswerValue)?.value?.source

val ActivityAnswer?.output: String? get() = (this as? OutputAnswerValue)?.value?.output

/** "Solution" on a code exercise: the learner asked for the working code instead of answering, which counts as a miss. */
fun revealedAnswer(): ActivityAnswer =
    RevealedAnswerValue(LessonStepAnswerActivityAnswerRevealed(LessonStepAnswerActivityAnswerRevealed.Kind.REVEALED))

val ActivityAnswer?.isRevealed: Boolean get() = this is RevealedAnswerValue

fun patternAnswer(pattern: String): ActivityAnswer =
    PatternAnswerValue(LessonStepAnswerActivityAnswerPattern(LessonStepAnswerActivityAnswerPattern.Kind.PATTERN, pattern))

val ActivityAnswer?.pattern: String? get() = (this as? PatternAnswerValue)?.value?.pattern

private const val MAX_PROGRAM_TEXT = 10_000

val ActivityAnswer?.query: String? get() = (this as? RowsAnswerValue)?.value?.query

fun rowsAnswer(
    result: QueryResult,
    query: String,
): ActivityAnswer =
    RowsAnswerValue(
        LessonStepAnswerActivityAnswerRows(
            columns = result.columns,
            kind = LessonStepAnswerActivityAnswerRows.Kind.ROWS,
            query = query.takeIf { it.length <= MAX_PROGRAM_TEXT },
            rows = result.rows.map { row -> row.map { it.answerCell() } },
        ),
    )

val ActivityAnswer?.rows: QueryResult?
    get() = (this as? RowsAnswerValue)?.value?.let { QueryResult(it.columns, it.rows.map { row -> row.map { cell -> cell.primitive() } }) }
