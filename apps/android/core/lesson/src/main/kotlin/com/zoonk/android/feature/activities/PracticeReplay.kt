package com.zoonk.android.feature.activities

import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.activities.code.output
import com.zoonk.android.feature.activities.code.patternAnswer
import com.zoonk.android.feature.activities.code.primitive
import com.zoonk.android.feature.activities.code.returnsRows
import com.zoonk.android.feature.activities.code.rows
import com.zoonk.android.feature.activities.code.withinTolerance
import com.zoonk.android.feature.player.engine.practiceValue
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.ActivityExpectedAnswer
import java.util.Locale
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentPatternTesterValue as Pattern
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFields.PlayableLibraryStepActivityContentPatternTesterFieldsFormulaValue as Formula
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFields.PlayableLibraryStepActivityContentPatternTesterFieldsRegexValue as RegexFields

internal fun ActivityExpected?.workedAnswer(task: StepContent.Activity): ActivityAnswer? {
    if (this is ActivityExpected.ActivityExpectedNumericValue) {
        return value.inputs?.let { controlAnswer(it.associate { input -> input.name to input.value }) } ?: numericAnswer(value.value)
    }
    if (this is ActivityExpected.ActivityExpectedChoiceValue) return choiceAnswer(value.optionId)
    val fields = (task.content as? Pattern)?.value?.fields
    if (fields is Formula) return patternAnswer(fields.value.solution)
    if (fields is RegexFields) return patternAnswer(fields.value.solution)
    if (task.frame.template in setOf("codeRunner", "sqlPlayground")) return null
    val expected = interaction ?: return null
    return runCatching {
        ApiJson.decodeFromString(ActivityAnswer.serializer(), ApiJson.encodeToString(ActivityExpectedAnswer.serializer(), expected))
    }.getOrNull()
}

fun StepContent.Activity.replay(
    answer: ActivityAnswer,
    expected: ActivityExpected?,
): StepResult {
    if (answer.isRevealed) return StepResult(false, checked = false, expected = expected)
    return when (val check = frame.check) {
        is ActivityCheck.ActivityCheckNumericValue -> {
            val target = check.value
            val number = practiceValue(answer)
            val correct = number != null && withinTolerance(target.answer, target.tolerance, number)
            StepResult(
                correct,
                expected = expected,
                feedback = target.explanation,
                correctAnswer = if (correct) null else formatAmount(target.answer, Locale.getDefault(), target.unit),
            )
        }

        is ActivityCheck.ActivityCheckChoiceValue -> {
            val selected = check.value.options.firstOrNull { it.id == answer.choiceId }
            StepResult(
                selected?.isCorrect == true,
                feedback = selected?.reason,
                expected = expected,
                correctAnswer =
                    check.value.options
                        .firstOrNull { it.isCorrect && it != selected }
                        ?.text,
            )
        }

        is ActivityCheck.ActivityCheckInteractionValue -> {
            val right =
                when (val solved = expected.interaction) {
                    is ActivityExpectedAnswer.ActivityExpectedRowsValue -> {
                        answer.rows?.let { result ->
                            val rows = solved.value.rows.map { row -> row.map { it.primitive() } }
                            returnsRows(result, solved.value.columns, rows, solved.value.orderMatters)
                        } == true
                    }

                    is ActivityExpectedAnswer.ActivityExpectedOutputValue -> {
                        answer.output?.trimEnd() == solved.value.output.trimEnd()
                    }

                    is ActivityExpectedAnswer.ActivityExpectedSelectionValue -> {
                        answer.selectionIds?.toSet() == solved.value.ids.toSet()
                    }

                    is ActivityExpectedAnswer.ActivityExpectedTimelineValue -> {
                        val targets = solved.value.targets
                        timelineHits(answer, targets)?.size == targets.size
                    }

                    else -> {
                        answer == expected.workedAnswer(this)
                    }
                }
            StepResult(right, feedback = check.value.explanation, expected = expected)
        }

        else -> {
            StepResult(false, checked = false)
        }
    }
}
