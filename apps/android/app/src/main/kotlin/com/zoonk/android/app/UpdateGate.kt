package com.zoonk.android.app

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.HostDefaultKey
import androidx.compose.runtime.HostDefaultProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.LocalHostDefaultProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigationevent.compose.NavigationEventDispatcherOwnerHostDefaultKey
import androidx.navigationevent.compose.rememberNavigationEventDispatcherOwner
import com.zoonk.android.feature.buddy.BuddyTraits
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppSection
import com.zoonk.android.navigation.section
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.Belt
import com.zoonk.android.ui.components.keepsRoom

/**
 * The app, or the update screen in its place once this build is one Zoonk no longer supports and Play has a newer one
 * ([AppContainer.updates]). It's decided only as the app opens or comes back, and never over what the learner has open or
 * hasn't sent, in this window or another. The app stays composed under it, so everything is where they left it if the screen goes away.
 */
@Composable
internal fun UpdateGate(
    app: AppContainer,
    navigator: AppNavigator,
    isAwaitingResult: () -> Boolean,
    content: @Composable () -> Unit,
) {
    val work = LocalOpenWork.current
    val awaiting by rememberUpdatedState(isAwaitingResult)
    val isAtRest = remember(app, navigator, work) { { !navigator.holdsWork && !work.isOpen && !app.drafts.hasUnsaved && !awaiting() } }

    // A process Android reclaimed comes back before its sheets and typed words do, so the window saves whether it had any.
    val before = rememberSaveable(saver = Saver<Boolean, Boolean>(save = { !isAtRest() }, restore = { it })) { false }

    // As the first frame is composed, not after it, so the app never flashes before the screen.
    val updates = remember(app) { app.updates.apply { opened(restoresWork = before, isAtRest) } }
    LifecycleEventEffect(Lifecycle.Event.ON_START) { updates.opened(isAtRest = isAtRest) }
    LaunchedEffect(updates, isAtRest) { snapshotFlow(isAtRest).collect { if (!it) updates.workOpened() } }
    DisposableEffect(updates, isAtRest) { onDispose { updates.closed(isAtRest) } }

    val isCovered by updates.isShown.collectAsStateWithLifecycle()

    // Covered, the app answers no back press, so back leaves it.
    CompositionLocalProvider(LocalHostDefaultProvider provides rememberWindowBack(enabled = !isCovered)) {
        Box(Modifier.keepsRoom(isShown = !isCovered)) { content() }
    }

    if (isCovered) {
        val context = LocalContext.current
        val buddy by app.savedBuddy.traits.collectAsStateWithLifecycle()
        UpdateScreen(buddy.look(), onUpdate = { openStoreListing(context) })
    }
}

/**
 * This window's back, for all it holds to stop answering at once. A default of the window, not a provided owner, because a
 * sheet's window has a back of its own that a provided one would hide. It stays the same owner, because Navigation keeps
 * the one it first found.
 */
@Composable
private fun rememberWindowBack(enabled: Boolean): HostDefaultProvider {
    val window = LocalHostDefaultProvider.current
    val back = rememberNavigationEventDispatcherOwner(enabled = enabled)

    return remember(window, back) {
        object : HostDefaultProvider {
            @Suppress("UNCHECKED_CAST")
            override fun <T> getHostDefault(key: HostDefaultKey<T>): T =
                if (key == NavigationEventDispatcherOwnerHostDefaultKey) back as T else window.getHostDefault(key)
        }
    }
}

/** The learner's own buddy, or the one everyone starts with. */
private fun BuddyTraits?.look(): BuddyLook =
    this?.let { BuddyLook(BuddyKind.of(it.kind), BuddyGlasses.of(it.glasses), Belt.fromKey(it.belt) ?: Belt.White) } ?: BuddyLook()

/** Setting up a goal and editing an answer are pages, not tasks, and leaving them midway loses their place. */
private val AppNavigator.holdsWork: Boolean
    get() = isTaskOpen || currentRoute.section == AppSection.Onboarding || currentRoute is AppRoute.ProfileQuestionEdit
