package com.zoonk.android.feature.missions

import com.zoonk.android.data.unknownValue
import com.zoonk.android.feature.story.doneBeats
import com.zoonk.api.models.OnboardingMission
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.OnboardingStep
import com.zoonk.api.models.OnboardingStepOpens
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** A mission or step newer than the build has no name here, and must not take another one's. */
class OnboardingMissionsUnknownValuesTest {
    @Test
    fun aMissionOrStepThisBuildDoesNotKnowIsNotListed() {
        val new = unknownValue<OnboardingMission>("OnboardingMission.key")
        val firstSteps =
            new.copy(
                key = OnboardingMission.Key.FIRST_STEPS,
                steps = listOf(unknownValue<OnboardingStep>("OnboardingStep.key")),
            )
        val shown = OnboardingMissions(finished = emptyList(), missions = listOf(new, firstSteps), next = null).known()

        assertEquals(listOf(OnboardingMission.Key.FIRST_STEPS), shown.missions.map(OnboardingMission::key))
        assertEquals(emptyList<OnboardingStep>(), shown.missions.single().steps)
    }

    @Test
    fun whatComesNextIsNotNamedWhenThisBuildDoesNotKnowIt() {
        assertNull(unknownValue<OnboardingMissions>("OnboardingMissions.next.mission").known().next)
        assertNull(unknownValue<OnboardingMissions>("OnboardingMissions.next.step").known().next)
    }

    @Test
    fun aFinishedMissionThisBuildDoesNotKnowGetsNoScreen() {
        val finished =
            unknownValue<OnboardingMissions>("OnboardingMissions.finished")
                .copy(missions = listOf(unknownValue<OnboardingMission>("OnboardingMission.key")))

        assertEquals(emptyList<Any>(), finished.doneBeats("save"))
    }

    @Test
    fun aStepThatOpensSomewhereNewOpensNothing() {
        assertNull(unknownValue<OnboardingStepOpens>("OnboardingStepOpens").target())
    }
}
