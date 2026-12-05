package com.zoonk.android.feature.activities.math

import com.zoonk.api.models.PlayableLibraryStepActivityContentDistributionExplorerFieldsDistributionNormal
import com.zoonk.api.models.PlayableLibraryStepActivityContentDistributionExplorerFieldsDistributionUniform
import org.junit.Assert.assertEquals
import org.junit.Test
import com.zoonk.api.models.PlayableLibraryStepActivityContentDistributionExplorerFieldsDistribution.PlayableLibraryStepActivityContentDistributionExplorerFieldsDistributionNormalValue as NormalValue
import com.zoonk.api.models.PlayableLibraryStepActivityContentDistributionExplorerFieldsDistribution.PlayableLibraryStepActivityContentDistributionExplorerFieldsDistributionUniformValue as UniformValue

/** Expected values are what main's `distribution.ts` and core's `distributionExplorer` value return for the same input; tick spacing is Android's own. */
class DistributionTest {
    private val iq =
        NormalValue(
            PlayableLibraryStepActivityContentDistributionExplorerFieldsDistributionNormal(
                PlayableLibraryStepActivityContentDistributionExplorerFieldsDistributionNormal.Kind.NORMAL,
                100.0,
                15.0,
            ),
        )
    private val dice =
        UniformValue(
            PlayableLibraryStepActivityContentDistributionExplorerFieldsDistributionUniform(
                PlayableLibraryStepActivityContentDistributionExplorerFieldsDistributionUniform.Kind.UNIFORM,
                6.0,
                0.0,
            ),
        )

    private fun fields(
        distribution: Distribution,
        handles: Interval,
        target: Interval,
    ) = DistributionFields(distribution, handles, target, unit = "points", valueLabel = "Score")

    @Test
    fun theShareBetweenTwoValuesIsCoresPercent() {
        assertEquals(95.44998742254873, percentBetween(iq, Interval(70.0, 130.0)), 1e-9)
        assertEquals(49.501505567283765, percentBetween(iq, Interval(90.0, 110.0)), 1e-9)
        assertEquals(25.249247216358118, percentBetween(iq, Interval(-500.0, 90.0)), 1e-9)
        assertEquals(16.666666666666664, percentBetween(dice, Interval(1.0, 2.0)), 1e-9)
        assertEquals(16.666666666666664, percentBetween(dice, Interval(-3.0, 1.0)), 1e-9)
    }

    @Test
    fun theAxisCoversThreeAndAHalfSdsSnappedToWholeSteps() {
        val iqFields = fields(iq, Interval(90.0, 110.0), Interval(70.0, 130.0))
        val iqDomain = distributionDomain(iqFields)

        assertEquals(47.5..152.5, iqDomain)
        assertEquals(5.0, handleStep(iqFields, iqDomain), 0.0)
        assertEquals(45.0..155.0, snapDomain(iqDomain, 5.0))
    }

    @Test
    fun theStepGetsFinerWhenTheTargetNeedsIt() {
        val fine = fields(iq, Interval(90.0, 110.0), Interval(71.0, 130.0))
        val diceFields = fields(dice, Interval(1.0, 2.0), Interval(0.5, 4.25))

        assertEquals(1.0, handleStep(fine, distributionDomain(fine)), 0.0)
        assertEquals(-1.5..7.5, distributionDomain(diceFields))
        assertEquals(0.05, handleStep(diceFields, distributionDomain(diceFields)), 0.0)
    }
}
