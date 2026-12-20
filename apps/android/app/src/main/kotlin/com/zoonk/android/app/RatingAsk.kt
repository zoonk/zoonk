package com.zoonk.android.app

import androidx.activity.compose.LocalActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.compose.currentStateAsState
import com.zoonk.android.feature.rating.RatingRequests
import com.zoonk.android.navigation.AppNavigator
import kotlinx.coroutines.delay
import kotlin.time.Duration.Companion.seconds

/**
 * The window asks for a rating once the lesson that made it due has closed and the learner is back on a page with no
 * task over it, never over a lesson, its story or a celebration.
 */
@Composable
internal fun AsksForRating(
    ratings: RatingRequests,
    navigator: AppNavigator,
) {
    val activity = LocalActivity.current ?: return
    val due by ratings.isDue.collectAsStateWithLifecycle()
    val lifecycle by LocalLifecycleOwner.current.lifecycle.currentStateAsState()
    val settled = due && !navigator.isTaskOpen && lifecycle.isAtLeast(Lifecycle.State.RESUMED)

    LaunchedEffect(settled) {
        if (!settled) return@LaunchedEffect
        // The task finishes closing and the page settles before Play's card.
        delay(1.seconds)
        ratings.ask(activity)
    }
}
