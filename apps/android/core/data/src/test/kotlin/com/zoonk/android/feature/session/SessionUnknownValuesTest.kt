package com.zoonk.android.feature.session

import com.zoonk.android.data.unknownValue
import com.zoonk.android.feature.mindmaps.MindMapShown
import com.zoonk.android.feature.mindmaps.shown
import com.zoonk.api.models.ChapterMindMap
import com.zoonk.api.models.ChapterMindMapStatus
import com.zoonk.api.models.GoalMindMap
import com.zoonk.api.models.GoalMission
import com.zoonk.api.models.MindMapGeneration
import com.zoonk.api.models.StudyMission
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class SessionUnknownValuesTest {
    @Test
    fun aDaysMissionThisBuildDoesNotKnowHasNoRow() {
        assertNull(unknownValue<GoalMission>("GoalMission.kind").toDayMission())
        assertNull(unknownValue<GoalMission>("GoalMission.status").toDayMission())
        assertNull(unknownValue<StudyMission>("StudyMission.kind").toDayMission())
        assertNull(unknownValue<StudyMission>("StudyMission.status").toDayMission())
    }

    @Test
    fun aMissionThatOpensSomewhereNewIsStillListedAndOpensNothing() {
        val mission = unknownValue<GoalMission>("GoalMission.opens").toDayMission()

        assertNotNull(mission)
        assertNull(mission!!.opens)
    }

    @Test
    fun aMindMapInAStateThisBuildDoesNotKnowOffersNothing() {
        val shown =
            listOf(
                unknownValue<GoalMindMap>("GoalMindMap.status").status.shown,
                unknownValue<ChapterMindMap>("ChapterMindMap.status").status.shown,
                unknownValue<ChapterMindMapStatus>("ChapterMindMapStatus.status").status.shown,
                unknownValue<MindMapGeneration>("MindMapGeneration.status").status.shown,
            )

        assertEquals(List(shown.size) { MindMapShown.Unavailable }, shown)
    }
}
