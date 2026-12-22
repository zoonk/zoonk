package com.zoonk.android.feature.player.steps

import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.activities.PracticeFixtures
import com.zoonk.android.feature.activities.math.formatModelOutput
import com.zoonk.android.feature.activities.math.formulaModelRenderer
import com.zoonk.android.feature.activities.math.formulaValue
import com.zoonk.android.feature.activities.sheetRenderer
import com.zoonk.android.feature.player.model.NumericCheck
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ActivityExpectedFormulaTolerance
import com.zoonk.api.models.ActivityRoundedAnswer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import java.util.Locale
import com.zoonk.api.models.ActivityCheck.ActivityCheckNumericValue as NumericCheckValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentFormulaModelValue as FormulaModelContent

/** Every number written for a numeric answer uses the precision its rounding hint names, which core decides. */
@RunWith(AndroidJUnit4::class)
class NumericAnswersTest {
    private fun activity(name: String) = ActivityFixtures.step(name).content as StepContent.Activity

    private fun check(activity: StepContent.Activity) = (activity.frame.check as NumericCheckValue).value

    private fun absolute(value: Double) = ActivityExpectedFormulaTolerance(ActivityExpectedFormulaTolerance.Kind.ABSOLUTE, value)

    @Test
    fun aTypedLengthDoesNotRequireMovingTheGuide() {
        val json =
            ApiJson.parseToJsonElement(
                """
                {"template":"formulaModel","prompt":"Measure the cell",
                "practice":{"bridge":{"title":"Length","text":"Measure"},"hints":[{"text":"Look"}]},
                "fields":{"outputs":[{"formula":"length * guide","id":"reading","label":"Length"}],
                "events":[{"name":"guide","label":"Guide"}],
                "variables":[{"control":"answer","initial":0,"label":"Length","max":30,"min":0,"name":"length","step":1}]},
                "check":{"answer":20,"kind":"numeric","explanation":"20 microns",
                "inputs":[{"name":"length","value":20},{"name":"guide","value":1}],"output":"reading","question":"Length?",
                "tolerance":{"kind":"absolute","value":0}}}
                """.trimIndent(),
            )
        val cell = ActivityFixtures.step(json, "cell").content as StepContent.Activity
        val read = checkNotNull(formulaModelRenderer.practice.numeric)
        assertEquals(20.0, read(cell.content, mapOf("length" to 20.0, "guide" to 0.0), "reading"))
    }

    @Test
    fun budgetChoicesHaveNoNumericGrade() {
        assertNull(sheetRenderer.practice.numeric)
    }

    @Test
    fun theCurrentsAcceptedByCoreReadAsTheSameTarget() {
        val activity = ActivityFixtures.step(PracticeFixtures.ohmsLaw, "lamp").content as StepContent.Activity
        val fields = (activity.content as FormulaModelContent).value.fields
        val locale = Locale.forLanguageTag("pt-BR")

        val readings =
            listOf(11.0, 12.0, 13.0, 14.0).map { resistance ->
                val current = checkNotNull(formulaValue(fields, mapOf("R" to resistance)))
                formatModelOutput(current, locale, check(activity).unit, 1)
            }
        assertEquals(listOf("0,5\u00a0A", "0,5\u00a0A", "0,5\u00a0A", "0,4\u00a0A"), readings)
    }

    @Test
    fun aCheckedAnswerShowsTheFewestDigitsThatKeepItsGrade() {
        val dice = activity("combinationGrid.dice")
        val shown = { check: NumericCheck, rounded: ActivityRoundedAnswer, value: Double, isCorrect: Boolean ->
            formatAmount(
                value,
                Locale.US,
                maximumFractionDigits = check.checkedAnswerDigits(value, isCorrect, rounded, minTolerance = null),
            )
        }
        val distance = check(activity("formulaModel.simulation")).copy(answer = 40.7747, tolerance = absolute(0.01))
        val months = check(activity("formulaModel.calculator")).copy(answer = 251.5421, tolerance = absolute(0.05))

        assertEquals("0.17", shown(check(dice), dice.roundedAnswer!!, 0.1667, true))
        // Just outside the tolerance: 41 would read as right, so the miss keeps the digit that shows it's off.
        assertEquals("40.785", shown(distance, ActivityRoundedAnswer(places = 0, `value` = 41.0), 40.7849, false))
        // Just inside it: 251 would read as wrong, so the hit keeps the digits that show it's close.
        assertEquals("251.5", shown(months, ActivityRoundedAnswer(places = 0, `value` = 252.0), 251.495, true))
    }

    @Test
    fun aModelsAskedOutputReadsAtOnePrecisionWhetherOrNotTheStepAsksForIt() {
        val start = 2653.2977051444223
        val model = activity("formulaModel")
        val explored = formatModelOutput(start, Locale.US, "$", null)
        val asked = formatModelOutput(start, Locale.US, "$", model.roundedAnswer?.places?.toInt())

        assertEquals("$2,653", explored)
        assertEquals(explored, asked)
    }
}
