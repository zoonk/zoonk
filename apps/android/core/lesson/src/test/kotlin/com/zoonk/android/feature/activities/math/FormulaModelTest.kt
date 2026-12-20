package com.zoonk.android.feature.activities.math

import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.api.ApiJson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import com.zoonk.api.models.ActivityNamedValue as CheckInput
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentFormulaModelValue as FormulaModelContent
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemRectangleValue as Bar
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemRectangle as Rectangle
import com.zoonk.api.models.TutorActivityFormulaModelFieldsShapesItemsItemLineWhen as Condition

/** Expected values are what main's `formula-model-view.ts` and core's `computeValue` return for main's fixtures. */
class FormulaModelTest {
    @Test
    fun theBarFollowsTheInputAndNeverShowsAnImpossibleResult() {
        val bar = Bar(Rectangle("40", "10", "20", Rectangle.Kind.RECTANGLE, "3*x+1", `when` = Condition("on", listOf(1.0))))

        fun draw(
            x: Double,
            on: Double = 1.0,
        ) = drawShapes(listOf(bar), mapOf("x" to x, "on" to on))

        fun width(x: Double) = (draw(x)!!.single().geometry as Geometry.Rectangle).size.width
        assertEquals(7f, width(2.0))
        assertEquals(10f, width(3.0))
        assertNull(draw(3.0, 0.0))
        assertNull(draw(100.0))
    }

    private fun fields(fixture: String) = (ActivityFixtures.content(fixture) as FormulaModelContent).value.fields

    private fun view(
        fixture: String,
        sliders: ModelValues,
        events: ModelValues = emptyMap(),
    ): ModelView {
        val fields = fields(fixture)
        return modelView(fields, checkNotNull(chartAxis(fields)), checkNotNull(chartedOutput(fields, null)), sliders, events)
    }

    @Test
    fun aRepeatedCheckInputPlacesTheAnswerAtItsLastValueAsCoreReadsIt() {
        val axis = checkNotNull(chartAxis(fields("formulaModel.scenario")))
        val inputs = listOf(CheckInput("price", 3.0), CheckInput("rentUp", 1.0), CheckInput("price", 4.0))

        assertEquals(4.0, answerX(inputs, axis), 0.0)
    }

    @Test
    fun aPracticeTargetMarksOnlyAMissWhereTheCurveReachesTheAnswerNearestTheLearner() {
        val curve = listOf(0.0 to 0.0, 2.0 to 4.0, 6.0 to 0.0)

        assertEquals(1.0, curve.practiceTargetX(2.0, near = 0.0, isCorrect = false)!!, 1e-9)
        assertEquals(4.0, curve.practiceTargetX(2.0, near = 5.0, isCorrect = false)!!, 1e-9)
        assertNull(curve.practiceTargetX(5.0, near = 2.0, isCorrect = false))
        assertNull(curve.practiceTargetX(2.0, near = 1.0, isCorrect = true))
    }

    @Test
    fun computesAnOutputAtTheCheckInputsWithWhatIfsOffUnlessTurnedOn() {
        assertEquals(1000.0, formulaValue(fields("formulaModel.scenario"), mapOf("price" to 4.0, "rentUp" to 1.0))!!, 1e-9)
        assertEquals(38.31570319208596, formulaValue(fields("formulaModel.simulation"), mapOf("angle" to 35.0))!!, 1e-9)
        assertEquals(6.707236051726107, formulaValue(fields("formulaModel.simulation"), mapOf("angle" to 35.0), "peak")!!, 1e-9)
        assertNull(formulaValue(fields("formulaModel.calculator"), mapOf("extra" to 900.0)))
        assertNull(formulaValue(fields("formulaModel.scenario"), mapOf("nope" to 1.0)))
    }

    @Test
    fun aWhatIfComparesWithTheSameSlidersBeforeIt() {
        val on = view("formulaModel.scenario", mapOf("price" to 4.0), mapOf("rentUp" to 1.0))
        val off = view("formulaModel.scenario", mapOf("price" to 4.0), mapOf("rentUp" to 0.0))

        assertEquals(BaselineKind.WhatIf, on.baseline?.kind)
        assertEquals(1000.0, on.chartedNow!!, 1e-9)
        assertEquals(1500.0, on.chartedBefore!!, 1e-9)
        assertEquals(Change(-500.0, 0), on.delta)
        assertEquals(1500.0, on.readouts.single().before!!, 1e-9)
        assertNull(off.readouts.single().before)
        assertEquals(listOf("Rent goes up $500"), on.activeLabels)
        assertEquals(683.59375, on.baselineCurve!![10].second, 1e-9)
        assertEquals(-1000.0..2000.0, on.yDomain)
        assertNull(off.baseline)
        assertEquals(-1000.0..2000.0, off.yDomain)
    }

    @Test
    fun aChangeRoundsItsReadoutsAsTheyAreWrittenAndKeepsTheDecimalsTheyShare() {
        val change = { initial: Double, x: Double ->
            val fields =
                ApiJson.decodeFromString(
                    FormulaFields.serializer(),
                    """
                    {"events":[{"label":"Move","name":"move"}],"outputs":[{"formula":"x + move * ($x - x)","id":"x","label":"Position","unit":"m"}],
                     "variables":[{"initial":$initial,"label":"Position","max":10,"min":-10,"name":"x","step":0.005}]}
                    """,
                )
            modelView(fields, fields.variables.first(), fields.outputs.first(), mapOf("x" to initial), mapOf("move" to 1.0)).delta
        }

        assertEquals(Change(1.01 - 1.0, 4), change(1.0, 1.005))
        assertEquals(Change(9.99 - -9.99, 2), change(-9.99, 9.99))
    }

    @Test
    fun aReadingShownAtTheAnswersPlacesChangesByTheReadingsAsShown() {
        val fields =
            ApiJson.decodeFromString(
                FormulaFields.serializer(),
                """
                {"events":[{"label":"Bypass","name":"bypass"}],"outputs":[{"formula":"6 / (30 + bypass * (R - 30))","id":"current","label":"Current","unit":"A"}],
                 "variables":[{"initial":30,"label":"Total resistance","max":30,"min":6,"name":"R","step":2,"unit":"Ω"}]}
                """,
            )
        val change = { resistance: Double ->
            modelView(
                fields,
                fields.variables.first(),
                fields.outputs.first(),
                mapOf("R" to resistance),
                mapOf("bypass" to 1.0),
                "current",
                1,
            ).delta
        }

        assertEquals(Change(0.1, 1), change(22.0))
        assertNull(change(28.0))
    }
}
