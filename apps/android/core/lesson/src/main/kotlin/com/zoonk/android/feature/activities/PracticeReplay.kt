package com.zoonk.android.feature.activities

import com.zoonk.android.feature.activities.code.patternAnswer
import com.zoonk.android.feature.activities.geometry.Molecule
import com.zoonk.android.feature.activities.geometry.moleculeAnswer
import com.zoonk.android.feature.activities.geometry.moleculeElements
import com.zoonk.android.feature.activities.music.KeyboardFretboard
import com.zoonk.android.feature.activities.music.notes
import com.zoonk.android.feature.activities.music.notesAnswer
import com.zoonk.android.feature.activities.music.rhythmAnswer
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.ActivityExpectedAnswer
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentPatternTesterValue as Pattern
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
