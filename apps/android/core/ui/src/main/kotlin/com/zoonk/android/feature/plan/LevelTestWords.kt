package com.zoonk.android.feature.plan

import androidx.compose.runtime.Composable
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

/** "Level" alone is the game's level, so the test says whose level it finds. */
@Composable
fun levelTestName(language: String?): String =
    if (language.isNullOrEmpty()) {
        stringResource(R.string.placementtest_any_language_level_title)
    } else {
        stringResource(R.string.placementtest_language_level_title, languageName(language, currentLocale()))
    }

/** What undoing a test-out or a Focus test put back. */
@Composable
fun restoredLessonsLine(lessons: Int): String =
    stringResource(if (lessons == 1) R.string.testout_lessons_back_one else R.string.testout_lessons_back_other)
