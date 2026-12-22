package com.zoonk.android.app

import androidx.activity.compose.LocalActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.compose.currentStateAsState
import com.google.android.play.core.review.ReviewManagerFactory
import com.zoonk.android.navigation.AppNavigator
import kotlinx.coroutines.delay
import kotlinx.coroutines.tasks.await
import kotlin.coroutines.cancellation.CancellationException
import kotlin.time.Duration.Companion.seconds

/**
 * The window asks for a rating once the lesson that made it due has closed and the learner is back on a page with no
 * task over it, never over a lesson, its story or a celebration.
 */
@Composable
internal fun AsksForRating(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val activity = LocalActivity.current ?: return
    val ratings = app.ratings
    val due by ratings.isDue.collectAsStateWithLifecycle()
    val lifecycle by LocalLifecycleOwner.current.lifecycle.currentStateAsState()
    val work = LocalOpenWork.current
    val isUpdateDue by app.updates.isShown.collectAsStateWithLifecycle()

    fun settled() = due && !navigator.isTaskOpen && !work.isOpen && !isUpdateDue && lifecycle.isAtLeast(Lifecycle.State.RESUMED)

    if (!settled()) return

    LaunchedEffect(activity, ratings) {
        delay(1.seconds)
        try {
            val manager = ReviewManagerFactory.create(activity)
            val info = manager.requestReviewFlow().await()
            if (settled() && ratings.claim()) manager.launchReviewFlow(activity, info)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            ratings.skip()
        }
    }
}
