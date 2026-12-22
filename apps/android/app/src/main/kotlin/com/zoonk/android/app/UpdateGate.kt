package com.zoonk.android.app

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigationevent.compose.LocalNavigationEventDispatcherOwner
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

/**
 * The app, or the update screen in its place once this build is one Zoonk no longer supports and Play has a newer one
 * ([AppContainer.updates]). It's decided only as the app opens or comes back, and never over what the learner has open or
 * hasn't sent. The app stays composed under it, so everything is where they left it if the screen goes away.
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
    val isAtRest = { !navigator.holdsWork && !work.isOpen && !app.drafts.hasUnsaved && !awaiting() }

    // A process Android reclaimed comes back before its sheets and typed words do, so the window saves whether it had any.
    val before = rememberSaveable(saver = Saver<Boolean, Boolean>(save = { !isAtRest() }, restore = { it })) { false }

    // As the first frame is composed, not after it, so the app never flashes before the screen.
    val updates = remember(app) { app.updates.apply { opened(isAtRest = !before && isAtRest()) } }
    LifecycleEventEffect(Lifecycle.Event.ON_START) { updates.opened(isAtRest()) }

    val isCovered by updates.isShown.collectAsStateWithLifecycle()

    // Covered, the app answers no back press, so back leaves it.
    CompositionLocalProvider(LocalNavigationEventDispatcherOwner provides rememberNavigationEventDispatcherOwner(enabled = !isCovered)) {
        Box(Modifier.shownUnless(isCovered)) { content() }
    }

    if (isCovered) {
        val context = LocalContext.current
        val buddy by app.savedBuddy.traits.collectAsStateWithLifecycle()
        UpdateScreen(buddy.look(), onUpdate = { openStoreListing(context) })
    }
}

/** The learner's own buddy, or the one everyone starts with. */
private fun BuddyTraits?.look(): BuddyLook =
    this?.let { BuddyLook(BuddyKind.of(it.kind), BuddyGlasses.of(it.glasses), Belt.fromKey(it.belt) ?: Belt.White) } ?: BuddyLook()

/** Setting up a goal and editing an answer are pages, not tasks, and leaving them midway loses their place. */
private val AppNavigator.holdsWork: Boolean
    get() = isTaskOpen || currentRoute.section == AppSection.Onboarding || currentRoute is AppRoute.ProfileQuestionEdit

/** Measured but not placed while [isCovered], so nothing under the cover draws or takes a tap, and TalkBack finds nothing there. */
private fun Modifier.shownUnless(isCovered: Boolean) =
    then(if (isCovered) Modifier.clearAndSetSemantics {} else Modifier).layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        layout(placeable.width, placeable.height) { if (!isCovered) placeable.place(0, 0) }
    }
