package com.zoonk.android.feature.today

import com.zoonk.android.feature.session.decodeFixture
import com.zoonk.android.feature.session.fixture
import com.zoonk.android.feature.session.toDayView
import com.zoonk.api.ApiJson
import com.zoonk.api.models.Today
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Test

class TodayCapTest {
    @Test
    fun aServerHeldLessonStaysCappedBeforeAWaitingCheckpoint() {
        assertEquals(setOf(0L), model(held = true).capped)
    }

    @Test
    fun aClaimedNextLessonWithoutAHoldStaysOpenAtTheCap() {
        assertEquals(setOf(1L), model(held = false).capped)
    }

    private fun model(held: Boolean): TodayDayModel {
        val today = decodeFixture<Today>("today", "session" to capDay(held), "allowance" to CAPPED_LESSONS)
        return TodayDayModel(TodayRead.Day(today, today.session.toDayView()), writingStalled = false)
    }
}

internal fun capDay(
    held: Boolean,
    practiceAvailable: Boolean = false,
): JsonObject {
    val lesson =
        fixture(
            "study-block",
            "kind" to "learn",
            "title" to "How bees share directions",
            "position" to 0,
            "estimatedMinutes" to 6,
        )
    val later =
        if (practiceAvailable) {
            fixture(
                "study-block",
                "kind" to "practice",
                "position" to 1,
                "estimatedMinutes" to 5,
                "questions" to 3,
                "id" to "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d01",
            )
        } else if (held) {
            fixture(
                "study-block",
                "kind" to "checkpoint",
                "screen" to "challenge",
                "checkpoint" to
                    ApiJson
                        .parseToJsonElement(
                            """{"kind":"boss","phase":1,"mock":false,"rematch":false,"call":false,"passMark":3,"timeLimitMinutes":null}""",
                        ).jsonObject,
                "waitReason" to "lessons",
                "estimatedMinutes" to 5,
                "questions" to 5,
                "position" to 1,
                "id" to "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d01",
            )
        } else {
            fixture(
                "study-block",
                "kind" to "learn",
                "title" to "Inside a hive",
                "position" to 1,
                "estimatedMinutes" to 6,
                "id" to "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d01",
            )
        }
    val hold =
        if (held) {
            ApiJson
                .parseToJsonElement(
                    """{"status":"limitReached","limit":{"availableAt":null,"limit":3,"period":"day","resource":"lessonStart","tier":"free"}}""",
                ).jsonObject
        } else {
            null
        }
    return fixture(
        "study-session",
        "blocks" to JsonArray(listOf(lesson, later)),
        "state" to "underway",
        "nextPosition" to if (practiceAvailable) 1 else 0,
        "nextBlockId" to (if (practiceAvailable) later else lesson)["id"],
        "held" to hold,
    )
}

internal val CAPPED_LESSONS =
    ApiJson
        .parseToJsonElement(
            """
            {"tier":"free","activeGoals":{"limit":1,"used":1},"examPrep":{"includesMockExams":false},"generatedLessons":null,
              "resets":{"day":"2026-10-29T00:00:00Z"},
              "items":[{"kind":"lessonStart","dailyLimit":3,"fairUseDailyLimit":null,"remaining":0,"totalLimit":null,
                "usedToday":3,"usedTotal":3,"availableAt":null,"rollingLimit":null,"usedLast30Days":3}]}
            """.trimIndent(),
        ).jsonObject
