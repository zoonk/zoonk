package com.zoonk.android.feature.catalog

import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R

/**
 * A course level's name from the API's value, which every generated model's level enum shares: "beginner" is "Beginner".
 * A course for professionals starts from its field's essentials, never as a beginner's.
 */
@Composable
@ReadOnlyComposable
fun courseLevelName(
    value: String,
    audience: String? = null,
): String? {
    return stringResource(
        when (value) {
            "overview" -> R.string.catalog_level_overview
            "beginner" -> if (audience == "practitioner") R.string.catalog_level_essentials else R.string.catalog_level_beginner
            "intermediate" -> R.string.catalog_level_intermediate
            "advanced" -> R.string.catalog_level_advanced
            else -> return null
        },
    )
}
