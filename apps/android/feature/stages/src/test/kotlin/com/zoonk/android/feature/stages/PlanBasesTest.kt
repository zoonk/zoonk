package com.zoonk.android.feature.stages

import com.zoonk.api.models.PathBase
import com.zoonk.api.models.PathBaseLessons
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.UUID

class PlanBasesTest {
    @Test
    fun changingYourMindAboutEveryLessonDoesNotSaveExtraDepthForAStudiedCore() {
        val studied =
            PathBase(
                area = "Math",
                name = "Fractions",
                skillId = UUID.randomUUID(),
                neededFor = emptyList(),
                studied = true,
                choice = PathBase.Choice.ESSENTIAL,
                choices = listOf(PathBase.Choices.DEEP),
                lessons = PathBaseLessons(deep = 6, essential = 2, quick = 1),
            )
        val open =
            studied.copy(
                name = "Ratios",
                skillId = UUID.randomUUID(),
                studied = false,
                choices = listOf(PathBase.Choices.DEEP, PathBase.Choices.ESSENTIAL, PathBase.Choices.QUICK, PathBase.Choices.SKIP),
                lessons = PathBaseLessons(deep = 12, essential = 4, quick = 1),
            )
        val items = listOf(studied, open)
        assertEquals(4L, lessonsOf(items) { it.choice })
        assertEquals(16L, lessonsOf(items) { it.chooseFor(PathBase.Choice.DEEP) })
        assertEquals(1L, lessonsOf(items) { it.chooseFor(PathBase.Choice.QUICK) })
        assertNull(sharedChoice(items) { if (it.studied) it.choice else PathBase.Choice.DEEP })
    }
}
