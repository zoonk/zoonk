package com.zoonk.android.feature.missions

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.session.DayMission
import com.zoonk.android.feature.session.MissionOpens
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.api.models.StudyMission.Kind

@Composable
fun missionName(
    mission: DayMission,
    buddyName: String,
): String =
    when (mission.kind) {
        Kind.UNKNOWN_DEFAULT_OPEN_API -> {
            ""
        }

        Kind.REVIEW -> {
            stringResource(R.string.missions_review)
        }

        Kind.SOMETHING_NEW -> {
            stringResource(R.string.missions_something_new)
        }

        Kind.FINISH_CHAPTER -> {
            mission.chapterTitle?.let { stringResource(R.string.missions_finish_chapter_named, it) }
                ?: stringResource(R.string.missions_finish_chapter)
        }

        Kind.CHALLENGE -> {
            stringResource(if (mission.rematch) R.string.missions_rematch else R.string.missions_challenge)
        }

        Kind.WEEKLY_CHALLENGE -> {
            stringResource(R.string.missions_challenge)
        }

        Kind.MOCK -> {
            stringResource(R.string.missions_mock)
        }

        Kind.ESSAY -> {
            stringResource(R.string.missions_essay)
        }

        Kind.PRACTICE -> {
            stringResource(R.string.missions_practice)
        }

        Kind.PRONUNCIATION -> {
            stringResource(R.string.missions_pronunciation)
        }

        Kind.CALL -> {
            stringResource(R.string.missions_call)
        }

        Kind.ASK_BUDDY -> {
            stringResource(R.string.missions_ask_buddy, buddyName)
        }

        Kind.WEAK_SPOT -> {
            mission.areaTitle?.let { stringResource(R.string.missions_practice_area, it) }
                ?: stringResource(R.string.missions_practice)
        }

        Kind.PRACTICE_MISTAKES -> {
            val count = mission.count ?: 0
            pluralStringResource(R.plurals.mistakes_practice_count, count, formatNumber(count.toDouble(), currentLocale()))
        }
    }

/** What TalkBack says a tap does, or null when the mission opens nothing. */
@Composable
fun missionOpenLabel(
    mission: DayMission,
    buddyName: String,
): String? {
    val opens = mission.opens?.takeUnless { mission.done } ?: return null

    return when (mission.kind) {
        Kind.UNKNOWN_DEFAULT_OPEN_API -> {
            null
        }

        Kind.REVIEW -> {
            stringResource(R.string.missions_open_review)
        }

        Kind.SOMETHING_NEW -> {
            stringResource(R.string.missions_open_new_lesson)
        }

        Kind.FINISH_CHAPTER -> {
            stringResource(R.string.missions_open_chapter)
        }

        Kind.CHALLENGE, Kind.WEEKLY_CHALLENGE -> {
            stringResource(R.string.missions_open_challenge)
        }

        Kind.MOCK -> {
            stringResource(
                if (opens ==
                    MissionOpens.MockChooser
                ) {
                    R.string.missions_open_mock_chooser
                } else {
                    R.string.missions_open_mock
                },
            )
        }

        Kind.ESSAY -> {
            stringResource(R.string.missions_open_essay)
        }

        Kind.PRACTICE, Kind.WEAK_SPOT -> {
            stringResource(R.string.missions_open_practice)
        }

        Kind.PRONUNCIATION -> {
            stringResource(R.string.missions_open_pronunciation)
        }

        Kind.PRACTICE_MISTAKES -> {
            stringResource(R.string.missions_open_mistake_practice)
        }

        Kind.CALL -> {
            stringResource(R.string.missions_open_call)
        }

        Kind.ASK_BUDDY -> {
            stringResource(R.string.missions_open_buddy, buddyName)
        }
    }
}

/** The kind a mission's row wears when no block of the day stands for it; the buddy's face and the Trickster come with the characters. */
val DayMission.learnKind: LearnKind get() = kind.learnKind

val Kind.learnKind: LearnKind
    get() =
        when (this) {
            Kind.ASK_BUDDY, Kind.CALL -> LearnKind.Conversation
            Kind.CHALLENGE, Kind.WEEKLY_CHALLENGE -> LearnKind.Challenge
            Kind.ESSAY -> LearnKind.Essay
            Kind.FINISH_CHAPTER, Kind.SOMETHING_NEW -> LearnKind.Lesson
            Kind.MOCK -> LearnKind.Mock
            Kind.PRACTICE, Kind.PRACTICE_MISTAKES, Kind.WEAK_SPOT, Kind.UNKNOWN_DEFAULT_OPEN_API -> LearnKind.Practice
            Kind.PRONUNCIATION, Kind.REVIEW -> LearnKind.Review
        }
