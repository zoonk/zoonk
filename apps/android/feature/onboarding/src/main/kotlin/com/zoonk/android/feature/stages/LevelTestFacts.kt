package com.zoonk.android.feature.stages

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.api.models.LanguageLevelTestResultResultRangesValue

@Composable
internal fun levelRangeFacts(ranges: Map<String, LanguageLevelTestResultResultRangesValue>): List<String> =
    listOfNotNull(
        ranges[READING]?.let { stringResource(R.string.placementtest_reading_range, levelRange(it)) },
        ranges[LISTENING]?.let { stringResource(R.string.placementtest_listening_range, levelRange(it)) },
    )

@Composable
internal fun lessonsSkippedLine(lessons: Int): String =
    if (lessons == 0) {
        stringResource(R.string.placementtest_no_lessons_skipped)
    } else {
        pluralStringResource(R.plurals.placementtest_lessons_skipped, lessons, lessons)
    }

private const val READING = "reading"

private const val LISTENING = "listening"
