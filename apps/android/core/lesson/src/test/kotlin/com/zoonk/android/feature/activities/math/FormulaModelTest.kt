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
        assertEquals(listOf("Rent goes up $500"), on.activeLabels)
        assertEquals(683.59375, on.baselineCurve!![10].second, 1e-9)
        assertEquals(-1000.0..2000.0, on.yDomain)
        assertNull(off.baseline)
        assertEquals(-1000.0..2000.0, off.yDomain)
    }

    @Test
    fun aReadoutChangesByWhatItShowsSoOneThatRoundsToItsStartHasNoChange() {
        val changes = { angle: Double ->
            view("formulaModel.simulation", mapOf("angle" to angle, "speed" to 20.0)).readouts.associate { it.output.id to it.change }
        }

        assertEquals(mapOf("distance" to null, "peak" to Change(15.3 - 5.1, 1)), changes(60.0))
        assertEquals(mapOf("distance" to Change(40.8 - 35.3, 2), "peak" to Change(10.2 - 5.1, 2)), changes(45.0))
        assertEquals(Change(0.0 - 35.3, 1), changes(90.0)["distance"])
    }

    @Test
    fun aChangeRoundsItsReadoutsAsTheyAreWrittenAndKeepsTheDecimalsTheyShare() {
        val change = { initial: Double, x: Double ->
            val fields =
                ApiJson.decodeFromString(
                    FormulaFields.serializer(),
                    """
                    {"outputs":[{"formula":"x","id":"x","label":"Position","unit":"m"}],
                     "variables":[{"initial":$initial,"label":"Position","max":10,"min":-10,"name":"x","step":0.005}]}
                    """,
                )
            modelView(fields, fields.variables.first(), fields.outputs.first(), mapOf("x" to x), emptyMap()).readouts.first().change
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
                {"outputs":[{"formula":"6 / R","id":"current","label":"Current","unit":"A"}],
                 "variables":[{"initial":30,"label":"Total resistance","max":30,"min":6,"name":"R","step":2,"unit":"Ω"}]}
                """,
            )
        val change = { resistance: Double ->
            modelView(fields, fields.variables.first(), fields.outputs.first(), mapOf("R" to resistance), emptyMap(), "current", 1)
                .readouts
                .first()
                .change
        }

        assertEquals(Change(0.1, 1), change(22.0))
        assertNull(change(28.0))
    }
}
