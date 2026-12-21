package com.zoonk.android.feature.session

import androidx.compose.runtime.Immutable
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.GoalMission
import com.zoonk.api.models.GoalMissionOpens
import com.zoonk.api.models.StudyMission
import java.util.UUID

/** One of the day's missions, as Today lists them and a story celebrates them. */
@Immutable
data class DayMission(
    val kind: StudyMission.Kind,
    val done: Boolean,
    val chapterTitle: String? = null,
    val areaTitle: String? = null,
    val rematch: Boolean = false,
    /** How many it asks for, such as the mistakes to practice. */
    val count: Int? = null,
    /** Where a tap leads; null for one that opens nothing. */
    val opens: MissionOpens? = null,
)

sealed interface MissionOpens {
    data class Stop(
        val stop: StopRef,
    ) : MissionOpens

    data object Pronunciation : MissionOpens

    data class Call(
        val chapterId: UUID,
    ) : MissionOpens

    data object Buddy : MissionOpens

    data class AreaPractice(
        val areaId: String,
    ) : MissionOpens

    data object MockChooser : MissionOpens

    data object MistakePractice : MissionOpens
}

/** The page a mission opens; a stop starts instead. */
fun MissionOpens.page(goalId: String): AppRoute? =
    when (this) {
        is MissionOpens.Stop -> null
        MissionOpens.Pronunciation -> AppRoute.Pronunciation(goalId)
        is MissionOpens.Call -> AppRoute.LanguageUnit(chapterId.toString())
        MissionOpens.Buddy -> AppRoute.Buddy()
        is MissionOpens.AreaPractice -> AppRoute.Chapter(areaId)
        MissionOpens.MockChooser -> AppRoute.MockChooser
        MissionOpens.MistakePractice -> AppRoute.MistakePractice()
    }

/** Null for a mission this app doesn't know. */
fun GoalMission.toDayMission(): DayMission? {
    val known = StudyMission.Kind.entries.firstOrNull { it.value == kind.value && it != StudyMission.Kind.UNKNOWN_DEFAULT_OPEN_API }
    if (known == null || status == GoalMission.Status.UNKNOWN_DEFAULT_OPEN_API) return null
    return DayMission(
        kind = known,
        done = status == GoalMission.Status.DONE,
        chapterTitle = detail?.chapterTitle,
        areaTitle = detail?.areaTitle,
        rematch = detail?.rematch == true,
        count = detail?.count?.toInt(),
        opens = opens?.toMissionOpens(),
    )
}

private fun GoalMissionOpens.toMissionOpens(): MissionOpens? =
    when (this) {
        is GoalMissionOpens.GoalMissionOpensStopValue -> MissionOpens.Stop(StopRef(value.goalId, value.stopKey))
        is GoalMissionOpens.GoalMissionOpensPronunciationValue -> MissionOpens.Pronunciation
        is GoalMissionOpens.GoalMissionOpensCallValue -> MissionOpens.Call(value.chapterId)
        is GoalMissionOpens.GoalMissionOpensBuddyValue -> MissionOpens.Buddy
        is GoalMissionOpens.GoalMissionOpensAreaPracticeValue -> MissionOpens.AreaPractice(value.areaId)
        is GoalMissionOpens.GoalMissionOpensMockChooserValue -> MissionOpens.MockChooser
        is GoalMissionOpens.GoalMissionOpensMistakePracticeValue -> MissionOpens.MistakePractice
        is GoalMissionOpens.GoalMissionOpensUnknownValue -> null
    }

/** A story's mission, which opens nothing. */
fun StudyMission.toDayMission(): DayMission? {
    if (kind == StudyMission.Kind.UNKNOWN_DEFAULT_OPEN_API || status == StudyMission.Status.UNKNOWN_DEFAULT_OPEN_API) return null
    return DayMission(
        kind = kind,
        done = status == StudyMission.Status.DONE,
        chapterTitle = detail?.chapterTitle,
        areaTitle = detail?.areaTitle,
        rematch = detail?.rematch == true,
        count = detail?.count?.toInt(),
    )
}
