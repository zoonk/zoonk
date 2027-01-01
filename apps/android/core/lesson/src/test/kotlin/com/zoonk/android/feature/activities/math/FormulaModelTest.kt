package com.zoonk.android.feature.activities.math

import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ActivityCheckNumeric
import com.zoonk.api.models.ActivityExpectedFormulaTolerance
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import com.zoonk.api.models.ActivityNamedValue as CheckInput
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentFormulaModelValue as FormulaModelContent
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemRectangleValue as Bar
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemLineWhen as Condition
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemRectangle as Rectangle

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
    fun aMissMarksTheNearestPassingStopOnTheLearnersCurve() {
        val axis = ModelVariable(0.0, "Width", 10.0, 0.0, "R", 1.0)
        val exact = ActivityExpectedFormulaTolerance(ActivityExpectedFormulaTolerance.Kind.ABSOLUTE, 0.0)
        val check = ActivityCheckNumeric(11.0, "Area", ActivityCheckNumeric.Kind.NUMERIC, "Area?", exact)

        fun target(
            formula: String,
            near: Double,
            answer: Double,
            max: Double = 10.0,
        ) = practiceTarget(
            axis.copy(max = max),
            ModelOutput(formula, "area", "Area"),
            mapOf("R" to near),
            check.copy(answer = answer),
            places = 2,
            isCorrect = false,
        )

        assertEquals(2.0 to 11.0, target("R * (7.5 - R)", 6.0, 11.0, max = 7.0))
        assertEquals(6.0 to 36.0, target("R * (12 - R)", 5.0, 36.0))
        assertEquals(2.0 to 12.0, target("R * (8 - R)", 4.0, 12.0))
        assertEquals(6.0 to 12.0, target("R * (8 - R)", 5.0, 12.0))
        assertNull(target("R * (8 - R)", 4.0, 11.0))
    }

    @Test
    fun onlyAMissPlotsTheActualReadingAcceptedAfterRounding() {
        val axis = ModelVariable(30.0, "Resistance", 30.0, 6.0, "R", 2.0)
        val output = ModelOutput("(V + cell) / R", "current", "Current")
        val values = mapOf("R" to 22.0, "V" to 5.0, "cell" to 1.0)
        val tolerance = ActivityExpectedFormulaTolerance(ActivityExpectedFormulaTolerance.Kind.ABSOLUTE, 0.0)
        val check = ActivityCheckNumeric(0.5, "Current", ActivityCheckNumeric.Kind.NUMERIC, "Current?", tolerance)

        assertEquals(12.0 to 0.5, practiceTarget(axis, output, values, check, 1, false))
        assertNull(practiceTarget(axis, output, values, check, 1, true))
        assertNull(practiceTarget(axis, output, values, check, 1, null))
        val tolerant = check.copy(tolerance = tolerance.copy(`value` = 0.1))
        assertEquals(16.0 to 0.375, practiceTarget(axis, output, values, tolerant, 1, false))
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
