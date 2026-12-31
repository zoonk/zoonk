package com.zoonk.android.feature.session

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.subscription.LogInAction
import com.zoonk.android.feature.wait.PlayLessonNow
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.comesBackLine
import com.zoonk.android.ui.components.gateSentence
import com.zoonk.android.ui.components.hasWayOn
import com.zoonk.android.ui.components.limitWords
import com.zoonk.android.ui.components.needsAccount

/** Main's `useHeldLessonLine`: what holds a lesson as one line, beside a button that already says the way on. */
@Composable
fun heldLessonLine(limit: Limit.Reached): String {
    if (limit.needsAccount) return stringResource(R.string.limit_lessons_guest_line)
    val words = limitWords(limit, LimitSubject.Lessons)
    return gateSentence(words.title.orEmpty(), if (words.opened) null else comesBackLine(limit, mentionSubscription = false))
}

private fun Limit.Reached.wayOn(): AppRoute = if (needsAccount) AppRoute.Login else AppRoute.Subscription

private val Limit.Reached.wayOnLabel: Int
    get() = if (needsAccount) R.string.limit_create_account else R.string.subscription_subscribe

/**
 * A held lesson's way on as a bar's actions, with the [lessons] a guest can still play, or "Log in" when none is left:
 * they may already have an account.
 */
@Composable
fun LessonLimitAction(
    limit: Limit.Reached,
    modifier: Modifier,
    navigate: (AppRoute) -> Unit,
    enabled: Boolean = true,
    lessons: TryLessons? = null,
) {
    if (!limit.hasWayOn) return
    when {
        lessons != null -> PlayLessonNow(lessons, quiet = true)
        limit.needsAccount -> LogInAction(onClick = { navigate(AppRoute.Login) }, enabled = enabled)
    }
    Button(onClick = { navigate(limit.wayOn()) }, modifier = modifier, enabled = enabled) {
        Text(stringResource(limit.wayOnLabel))
    }
}

/** Main's `HeldCover`: the next lesson keeps its place while a cap holds it: when more come back, and the way on. */
@Composable
fun HeldLessonCover(
    cover: Cover,
    limit: Limit.Reached,
    navigate: (AppRoute) -> Unit,
) {
    LearnCover(
        cover.copy(line = heldLessonLine(limit), held = true),
        CoverAction(stringResource(limit.wayOnLabel), { navigate(limit.wayOn()) }).takeIf { limit.hasWayOn },
        second = CoverAction(stringResource(R.string.gate_log_in), { navigate(AppRoute.Login) }).takeIf { limit.needsAccount },
    )
}
