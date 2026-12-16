package com.zoonk.android.feature.plan

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.languageName
import com.zoonk.api.models.LanguageLevelTestResultResultRangesValue

/** "B1–B2": the levels a skill's answers place it between, never one level it can't promise. */
@Composable
fun levelRange(range: LanguageLevelTestResultResultRangesValue): String =
    if (range.low.value ==
        range.high.value
    ) {
        range.low.value
    } else {
        stringResource(R.string.placementtest_level_range, range.low.value, range.high.value)
    }

/** A language test's ranges, reading then listening, each named by its skill. */
@Composable
fun levelRangeFacts(ranges: Map<String, LanguageLevelTestResultResultRangesValue>): List<String> =
    listOfNotNull(
        ranges[READING]?.let { stringResource(R.string.placementtest_reading_range, levelRange(it)) },
        ranges[LISTENING]?.let { stringResource(R.string.placementtest_listening_range, levelRange(it)) },
    )

@Composable
fun lessonsSkippedLine(lessons: Int): String =
    if (lessons == 0) {
        stringResource(R.string.placementtest_no_lessons_skipped)
    } else {
        pluralStringResource(R.plurals.placementtest_lessons_skipped, lessons, lessons)
    }

/** "Level" alone is the game's level, so the test says whose level it finds. */
@Composable
fun levelTestName(language: String?): String =
    if (language.isNullOrEmpty()) {
        stringResource(R.string.placementtest_any_language_level_title)
    } else {
        stringResource(R.string.placementtest_language_level_title, languageName(language, currentLocale()))
    }

private const val READING = "reading"

private const val LISTENING = "listening"

/** What undoing a test-out or a Focus test put back. */
@Composable
fun restoredLessonsLine(lessons: Int): String =
    stringResource(if (lessons == 1) R.string.testout_lessons_back_one else R.string.testout_lessons_back_other)
