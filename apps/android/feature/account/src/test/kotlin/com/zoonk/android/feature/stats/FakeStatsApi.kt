package com.zoonk.android.feature.stats

import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.api.ApiJson
import com.zoonk.api.models.CurrentUserActivityResponseActivity
import com.zoonk.api.models.CurrentUserEnergyResponseEnergy
import com.zoonk.api.models.CurrentUserProgressResponse
import com.zoonk.api.models.CurrentUserScorePatternsResponsePatterns
import com.zoonk.api.models.CurrentUserScoreResponseScore
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.time.temporal.TemporalAdjusters

/** Tuesday and Sunday share the lead unless the whole week scores alike. */
internal class FakeStatsApi(
    val studied: Boolean,
    private val evenWeek: Boolean = false,
) : StatsApi {
    private val dayVerdict = if (evenWeek) """{"kind":"even","points":4}""" else """{"kind":"best","points":null}"""
    private val verdicts =
        """"dayVerdict":$dayVerdict,"minimumAnswers":10,"timeVerdict":{"kind":"best","points":null},""" +
            """"weekSpread":{"high":92,"low":${if (evenWeek) 88 else 74}}"""

    private fun weekday(
        day: String,
        correct: Int,
    ): String {
        val right = if (evenWeek) correct.coerceAtLeast(44) else correct
        val percent = right * 2
        return """{"correctAnswers":$right,"incorrectAnswers":${50 - right},"best":${!evenWeek && right == 46},
            "percent":$percent,"score":$percent,"totalAnswers":50,"dayOfWeek":"$day"}"""
    }

    private val completionsByDay =
        (0 until 60).map { ago ->
            when {
                !studied -> 0
                ago == 0 -> 5
                ago == 1 -> 3
                else -> (ago * 7 % 11).takeIf { it < 5 } ?: 0
            }
        }
    private val lessonCompletions = completionsByDay.sum()
    private val secondsPerLesson = 240
    private val activityTotals =
        """"learningDays":${completionsByDay.count { it > 0 }},"totalLearningSeconds":${lessonCompletions * secondsPerLesson},""" +
            """"totalLessonCompletions":$lessonCompletions"""

    override suspend fun progress(session: AuthenticatedSession): CurrentUserProgressResponse =
        ApiJson.decodeFromString(
            if (studied) {
                """{"activity":{$activityTotals},"energy":{"currentEnergy":64},
                    "level":{"belt":"yellow","bpPerLevel":100,"bpToNextLevel":40,"isMaxLevel":false,"level":3,
                    "nextBelt":{"belt":"orange","brainPowerToGo":740,"startBrainPower":2000},"progressInLevel":60,"totalBrainPower":1260},
                    "score":{"correctAnswers":45,"incorrectAnswers":15,"score":75,"totalAnswers":60}}"""
            } else {
                """{"activity":{"learningDays":0,"totalLearningSeconds":0,"totalLessonCompletions":0}}"""
            },
        )

    override suspend fun energy(session: AuthenticatedSession): CurrentUserEnergyResponseEnergy =
        ApiJson.decodeFromString(
            """{"currentEnergy":64,"insights":{"averageEnergy":58.25,"fullEnergyDays":2},"days":[${yearOf { day, ago ->
                val energy =
                    if (ago == 0) {
                        "64"
                    } else if (ago > 90) {
                        "null"
                    } else {
                        (100 - ago * 7 % 90).toString()
                    }
                """{"date":"$day","energy":$energy}"""
            }}]}""",
        )

    override suspend fun activity(session: AuthenticatedSession): CurrentUserActivityResponseActivity =
        ApiJson.decodeFromString(
            """{$activityTotals,"days":[${yearOf { day, ago ->
                val count = completionsByDay.getOrElse(ago) { 0 }
                """{"date":"$day","lessonCompletions":$count,"studied":${count > 0},"timeSpentSeconds":${count * secondsPerLesson}}"""
            }}]}""",
        )

    override suspend fun score(session: AuthenticatedSession): CurrentUserScoreResponseScore =
        ApiJson.decodeFromString(
            """{"correctAnswers":45,"incorrectAnswers":15,"score":75,"totalAnswers":60,"periodStart":"2026-07-31","periodEnd":"2026-10-28",
                "dataPoints":[{"correctAnswers":20,"incorrectAnswers":10,"score":66.7,"totalAnswers":30,"date":"2026-10-20"},
                {"correctAnswers":25,"incorrectAnswers":5,"score":83.3,"totalAnswers":30,"date":"2026-10-27"}]}""",
        )

    /** Every state a column has: the best, counted ones, one under the minimum (Friday, the evening) and one without answers. */
    override suspend fun patterns(session: AuthenticatedSession): CurrentUserScorePatternsResponsePatterns? =
        if (!studied) {
            null
        } else {
            ApiJson.decodeFromString(
                """{$verdicts,
                "strongestWeekday":{"correctAnswers":46,"incorrectAnswers":4,"score":92,"totalAnswers":50,"dayOfWeek":"tuesday"},
                "weekdays":[${weekday("sunday", 46)}, ${weekday("monday", 42)}, ${weekday("tuesday", 46)},
                ${weekday("wednesday", 40)}, ${weekday("thursday", 37)},
                {"correctAnswers":7,"incorrectAnswers":0,"best":false,"percent":100,"score":100,"totalAnswers":7,"dayOfWeek":"friday"},
                {"correctAnswers":0,"incorrectAnswers":0,"best":false,"percent":0,"score":0,"totalAnswers":0,"dayOfWeek":"saturday"}],
                "strongestTime":{"correctAnswers":91,"incorrectAnswers":9,"score":91,"totalAnswers":100,"period":"morning"},
                "times":[{"correctAnswers":0,"incorrectAnswers":0,"best":false,"percent":0,"score":0,"totalAnswers":0,"period":"night"},
                {"correctAnswers":91,"incorrectAnswers":9,"best":true,"percent":91,"score":91,"totalAnswers":100,"period":"morning"},
                {"correctAnswers":79,"incorrectAnswers":21,"best":false,"percent":79,"score":79,"totalAnswers":100,"period":"afternoon"},
                {"correctAnswers":4,"incorrectAnswers":2,"best":false,"percent":67,"score":66.7,"totalAnswers":6,"period":"evening"}]}""",
            )
        }
}

/** A year of days up to 2026-10-28 from the week's first day, as the API sends them; `ago` counts back from the newest. */
private fun yearOf(day: (LocalDate, Int) -> String): String {
    val newest = LocalDate.of(2026, 10, 28)
    return generateSequence(newest.minusWeeks(52).with(TemporalAdjusters.previousOrSame(DayOfWeek.SUNDAY))) { it.plusDays(1) }
        .takeWhile { !it.isAfter(newest) }
        .joinToString(",") { day(it, ChronoUnit.DAYS.between(it, newest).toInt()) }
}
