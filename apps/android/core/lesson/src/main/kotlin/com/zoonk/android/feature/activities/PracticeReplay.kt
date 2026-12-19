package com.zoonk.android.feature.activities

import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.activities.code.output
import com.zoonk.android.feature.activities.code.pattern
import com.zoonk.android.feature.activities.code.patternAnswer
import com.zoonk.android.feature.activities.code.primitive
import com.zoonk.android.feature.activities.code.returnsRows
import com.zoonk.android.feature.activities.code.rows
import com.zoonk.android.feature.activities.code.sameOutput
import com.zoonk.android.feature.activities.code.testFormula
import com.zoonk.android.feature.activities.code.withinTolerance
import com.zoonk.android.feature.activities.geometry.AtomFill
import com.zoonk.android.feature.activities.geometry.Molecule
import com.zoonk.android.feature.activities.geometry.MoleculeBuild
import com.zoonk.android.feature.activities.geometry.molecule
import com.zoonk.android.feature.activities.geometry.moleculeAnswer
import com.zoonk.android.feature.activities.geometry.moleculeElements
import com.zoonk.android.feature.activities.music.KeyboardFretboard
import com.zoonk.android.feature.activities.music.MusicNotes
import com.zoonk.android.feature.activities.music.Rhythm
import com.zoonk.android.feature.activities.music.TapStatus
import com.zoonk.android.feature.activities.music.notes
import com.zoonk.android.feature.activities.music.notesAnswer
import com.zoonk.android.feature.activities.music.rhythm
import com.zoonk.android.feature.activities.music.rhythmAnswer
import com.zoonk.android.feature.activities.reasoning.sameCell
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
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentRhythmTapperValue as RhythmTask
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFields.PlayableLibraryStepActivityContentPatternTesterFieldsFormulaValue as Formula
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFields.PlayableLibraryStepActivityContentPatternTesterFieldsRegexValue as RegexFields

internal fun ActivityExpected?.workedAnswer(task: StepContent.Activity): ActivityAnswer? {
    if (this is ActivityExpected.ActivityExpectedNumericValue) {
        return value.inputs?.takeIf { task.frame.usesControls }?.let { controlAnswer(it.associate { input -> input.name to input.value }) }
            ?: numericAnswer(value.value)
    }
    if (this is ActivityExpected.ActivityExpectedChoiceValue) return choiceAnswer(value.optionId)
    val fields = (task.content as? Pattern)?.value?.fields
    if (fields is Formula) return patternAnswer(fields.value.solution)
    if (fields is RegexFields) return patternAnswer(fields.value.solution)
    if (task.frame.template in setOf("codeRunner", "sqlPlayground")) return null
    val expected = interaction ?: return null
    when (expected) {
        is ActivityExpectedAnswer.ActivityExpectedPitchClassesValue -> {
            return notesAnswer(KeyboardFretboard.notes(expected.value.pitchClasses.map(Double::toInt)))
        }

        is ActivityExpectedAnswer.ActivityExpectedRhythmValue -> {
            return rhythmAnswer(expected.value.tapTimesMs, null)
        }

        is ActivityExpectedAnswer.ActivityExpectedMoleculeValue -> {
            return moleculeElements?.let(Molecule::findStructure)?.let(::moleculeAnswer)
        }

        is ActivityExpectedAnswer.ActivityExpectedTimelineValue -> {
            return timelineAnswer(expected.value.targets.map { it.id to it.year })
        }

        else -> {
            return runCatching {
                val encoded = ApiJson.encodeToString(ActivityExpectedAnswer.serializer(), expected)
                ApiJson.decodeFromString(ActivityAnswer.serializer(), encoded)
            }.getOrNull()
        }
    }
}

fun StepContent.Activity.replay(
    answer: ActivityAnswer,
    expected: ActivityExpected?,
    passingPattern: String? = null,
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
                        answer.output?.let { sameOutput(it, solved.value.output) } == true
                    }

                    is ActivityExpectedAnswer.ActivityExpectedPitchClassesValue -> {
                        answer.notes?.let(MusicNotes::pitchClasses) == solved.value.pitchClasses.map(Double::toInt)
                    }

                    is ActivityExpectedAnswer.ActivityExpectedRhythmValue -> {
                        val task = (content as? RhythmTask)?.value?.fields
                        val taps = answer.rhythm
                        val beat = 60_000.0 / (task?.tempo ?: 1)
                        val times = solved.value.tapTimesMs
                        val tolerance = solved.value.toleranceMs.toInt()
                        taps != null && taps.tapTimesMs.size == times.size &&
                            Rhythm
                                .results(
                                    beat,
                                    taps.deviceDelayMs,
                                    times,
                                    taps.tapTimesMs,
                                    tolerance,
                                ).hits
                                .all { it.status == TapStatus.OnTime }
                    }

                    is ActivityExpectedAnswer.ActivityExpectedLinksValue -> {
                        answer.links?.toSet() ==
                            solved.value.links
                                .map { it.from to it.to }
                                .toSet()
                    }

                    is ActivityExpectedAnswer.ActivityExpectedMoleculeValue -> {
                        val build = answer.molecule
                        build != null && Molecule.counts(build) == expected.moleculeElements &&
                            build.atoms.all { Molecule.fill(build, it) == AtomFill.Full } &&
                            build.connected()
                    }

                    is ActivityExpectedAnswer.ActivityExpectedGridValue -> {
                        val cells = answer.gridCells
                        cells != null && cells.size == solved.value.cells.size &&
                            cells.zip(solved.value.cells).all { (a, b) ->
                                sameCell(a, b)
                            }
                    }

                    is ActivityExpectedAnswer.ActivityExpectedRegexValue -> {
                        answer.pattern != null && answer.pattern == passingPattern
                    }

                    is ActivityExpectedAnswer.ActivityExpectedFormulaValue -> {
                        val fields = ((content as? Pattern)?.value?.fields as? Formula)?.value
                        fields != null && testFormula(answer.pattern.orEmpty(), fields.examples, fields.tolerance).all { it.passes }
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

private fun MoleculeBuild.connected(): Boolean {
    val reached = mutableSetOf(atoms.firstOrNull()?.id ?: return false)
    do {
        val size = reached.size
        for (bond in bonds) {
            if (bond.from in reached) reached.add(bond.to)
            if (bond.to in reached) reached.add(bond.from)
        }
    } while (reached.size > size)
    return reached.size == atoms.size
}
