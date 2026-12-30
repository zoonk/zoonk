package com.zoonk.android.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.rememberDecoratedNavEntries
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import com.zoonk.android.app.openWebPage

/**
 * One window's navigation, and the only way features navigate (Apple's `AppRouter`): a back stack
 * per tab, kept across tab switches; the selected tab; and the full-screen tasks over the frame.
 */
@Stable
class AppNavigator(
    private val stacks: Map<AppTab, NavBackStack<NavKey>>,
    private val selected: MutableState<AppTab>,
    internal val tasks: NavBackStack<NavKey>,
    /** The tab whose pages were open before the active goal changed. */
    private val earlierGoalTab: MutableState<AppTab?> = mutableStateOf(null),
    private val openWebPage: (AppRoute.WebPage) -> Unit,
) {
    private var tappedLesson: AppRoute.Lesson? = null

    fun takeLessonTap(route: AppRoute.Lesson): Boolean = (tappedLesson == route).also { tappedLesson = null }

    val selectedTab: AppTab
        get() = selected.value

    val currentRoute: AppRoute
        get() = (tasks.lastOrNull() ?: currentStack.last()) as AppRoute

    val previousRoute: AppRoute?
        get() = (if (isTaskOpen) tasks else currentStack).let { it.getOrNull(it.lastIndex - 1) as? AppRoute }

    val isTaskOpen: Boolean
        get() = tasks.isNotEmpty()

    var isSwitchingTabs = false
        private set

    private val currentStack: NavBackStack<NavKey>
        get() = stack(selectedTab)

    internal fun stack(tab: AppTab): NavBackStack<NavKey> = stacks.getValue(tab)

    /** Shows a tab where the learner left it, closing any task; the selected tab goes back to its root. */
    fun select(tab: AppTab) {
        tasks.clear()

        if (tab == selectedTab) {
            popTo(currentStack, size = 1)
        } else {
            leaveFor(tab)
        }

        isSwitchingTabs = true
    }

    /**
     * Opens a route where it belongs: a tab's root on its tab; a page or a section's page on the
     * current tab, after closing any task (so a lesson's "See the plan" lands on the stack); a task
     * over everything; a web page in a Custom Tab. A route already open is gone back to, not stacked
     * again.
     */
    fun open(route: AppRoute) {
        tappedLesson = (route as? AppRoute.Lesson)?.takeIf { it.blockId != null || it.stop != null }
        when (val presentation = route.presentation) {
            is Presentation.Tab -> {
                showRoot(presentation.tab, root = route)
            }

            Presentation.Push, is Presentation.Section -> {
                tasks.clear()
                pushPage(route)
            }

            Presentation.Task -> {
                push(tasks, route)
            }

            Presentation.Web -> {
                openWebPage(route as AppRoute.WebPage)
            }
        }

        isSwitchingTabs = false
    }

    /**
     * Opens the task `route` with the task `beneath` under it, in one step: closing `route` shows
     * `beneath`, such as a lesson opened from the session, which goes on after it.
     */
    fun openOver(
        route: AppRoute,
        beneath: AppRoute,
    ) {
        push(tasks, beneath)
        push(tasks, route)
        isSwitchingTabs = false
    }

    /**
     * Opens a link from outside the app (App Links): a page on a fresh stack of its tab (the tab's
     * root, then the page), so back leads where the page belongs; a task over the frame, with its own page beneath it.
     */
    fun openLink(route: AppRoute) {
        route.pageBeneath?.let(::openLink)
        when (route.presentation) {
            is Presentation.Tab, Presentation.Task, Presentation.Web -> {
                open(route)
            }

            Presentation.Push, is Presentation.Section -> {
                showRoot(route.homeTab)
                pushPage(route)
            }
        }

        tappedLesson = null
        isSwitchingTabs = false
    }

    /**
     * Back, as the system's back does: the top task, else the tab's top page, else from another
     * tab's root to Learn, whose root leaves the app. False when there's nothing left to go back to.
     */
    fun back(): Boolean {
        val stack = currentStack

        when {
            tasks.isNotEmpty() -> tasks.removeAt(tasks.lastIndex)
            stack.size > 1 -> stack.removeAt(stack.lastIndex)
            selectedTab != AppTab.Learn -> leaveFor(AppTab.Learn)
            else -> return false
        }

        isSwitchingTabs = false
        return true
    }

    fun closeTask() {
        if (tasks.isNotEmpty()) {
            tasks.removeAt(tasks.lastIndex)
        }

        isSwitchingTabs = false
    }

    /**
     * Leaves the section on top (settings, statistics, the catalog, onboarding) as a whole, back to
     * the page it was opened from, however deep the learner went in it.
     */
    fun closeSection() {
        val stack = currentStack
        val section = (stack.last() as AppRoute).section ?: return

        popTo(stack, size = stack.indexOfLast { (it as AppRoute).section != section } + 1)
        isSwitchingTabs = false
    }

    /** Shows a tab at its root, closing any task: where "New goal" and a finished sign-in lead. */
    fun showRoot(
        tab: AppTab,
        root: AppRoute = tab.root,
    ) {
        val stack = stack(tab)

        tasks.clear()
        leaveFor(tab)
        popTo(stack, size = 1)

        if (stack.first() != root) {
            stack[0] = root
        }

        isSwitchingTabs = false
    }

    /**
     * Drops every page and task, for another learner or goal: what they showed belonged to the
     * previous one. [keeping] stays open, such as the sign-in still asking for the new learner's name.
     */
    fun popToRoots(keeping: AppRoute? = null) {
        tasks.retainAll { it == keeping }
        AppTab.entries.forEach { tab -> popTo(stack(tab), size = 1) }
        isSwitchingTabs = false
    }

    /**
     * The tabs show another goal now, started or switched to, so a page opened before it, such as the catalog it was
     * found in, doesn't come back in place of its plan. The page the learner is on stays until they leave its tab.
     */
    fun activeGoalChanged() {
        AppTab.entries.filter { it != selectedTab }.forEach { tab -> popTo(stack(tab), size = 1) }
        if (currentStack.any { it is AppRoute.Stage }) {
            popTo(currentStack, size = 1)
            leaveFor(AppTab.Learn)
            return
        }
        earlierGoalTab.value = selectedTab
    }

    private fun leaveFor(tab: AppTab) {
        if (tab != selectedTab && (selectedTab == earlierGoalTab.value || currentStack.last() is AppRoute.Stage)) {
            popTo(currentStack, size = 1)
            earlierGoalTab.value = null
        }

        selected.value = tab
    }

    /** A page opened from the tab's root belongs to the goal the root shows. */
    private fun pushPage(route: AppRoute) {
        if (currentStack.size == 1) earlierGoalTab.value = null
        push(currentStack, route)
    }

    /** A page already open is gone back to, and shown at the place [route] asks for, such as Speaking at a task. */
    private fun push(
        stack: NavBackStack<NavKey>,
        route: AppRoute,
    ) {
        val index = stack.indexOfFirst { (it as AppRoute).isSamePage(route) }

        if (index >= 0) {
            popTo(stack, size = index + 1)
            if (stack[index] != route) stack[index] = route
        } else {
            stack.add(route)
        }
    }

    private fun popTo(
        stack: NavBackStack<NavKey>,
        size: Int,
    ) {
        while (stack.size > size) {
            stack.removeAt(stack.lastIndex)
        }
    }
}

/** The window's navigator, its stacks and selected tab saved across recreation and process death. */
@Composable
fun rememberAppNavigator(): AppNavigator {
    val context = LocalContext.current
    val language by rememberUpdatedState(LocalConfiguration.current.locales[0].language)
    val learn = rememberNavBackStack(AppTab.Learn.root)
    val practice = rememberNavBackStack(AppTab.Practice.root)
    val buddy = rememberNavBackStack(AppTab.Buddy.root)
    val tasks = rememberNavBackStack()
    val selected = rememberSaveable { mutableStateOf(AppTab.Learn) }
    val earlierGoalTab = rememberSaveable { mutableStateOf<AppTab?>(null) }

    return remember(learn, practice, buddy, tasks, selected, earlierGoalTab, context) {
        AppNavigator(
            stacks = mapOf(AppTab.Learn to learn, AppTab.Practice to practice, AppTab.Buddy to buddy),
            selected = selected,
            tasks = tasks,
            earlierGoalTab = earlierGoalTab,
            openWebPage = { page -> openWebPage(context, AppLink.webUrl(page, language)) },
        )
    }
}

/**
 * What the shell's display shows, decorated per stack so each entry keeps its saved state and
 * ViewModels while it's on its stack, shown or not: Learn's stack, the selected tab's above it (so
 * back from another tab's root leads to Learn), then the tasks.
 */
@Composable
fun AppNavigator.rememberEntries(entryProvider: (NavKey) -> NavEntry<NavKey>): List<NavEntry<NavKey>> {
    val tabEntries = AppTab.entries.associateWith { tab -> key(tab) { rememberStackEntries(stack(tab), tab.name, entryProvider) } }
    val taskEntries = key("tasks") { rememberStackEntries(tasks, "tasks", entryProvider) }
    val selectedEntries = if (selectedTab == AppTab.Learn) emptyList() else tabEntries.getValue(selectedTab)

    return tabEntries.getValue(AppTab.Learn) + selectedEntries + taskEntries
}

/**
 * One stack's entries, their content keys scoped to the stack: the same page can be open on two
 * tabs, and each keeps its own state.
 */
@Composable
private fun rememberStackEntries(
    stack: NavBackStack<NavKey>,
    scope: String,
    entryProvider: (NavKey) -> NavEntry<NavKey>,
): List<NavEntry<NavKey>> {
    val scopedProvider =
        remember(scope, entryProvider) {
            { key: NavKey ->
                val entry = entryProvider(key)
                NavEntry(key, contentKey = "$scope/${entry.contentKey}", metadata = entry.metadata) { entry.Content() }
            }
        }

    return rememberDecoratedNavEntries(
        backStack = stack,
        entryDecorators =
            listOf(
                rememberSaveableStateHolderNavEntryDecorator(),
                rememberViewModelStoreNavEntryDecorator(),
            ),
        entryProvider = scopedProvider,
    )
}

private fun AppRoute.isSamePage(other: AppRoute): Boolean =
    this == other ||
        (this is AppRoute.Speaking && other is AppRoute.Speaking) ||
        (this is AppRoute.Person && other is AppRoute.Person && username == other.username) ||
        (this is AppRoute.Essay && other is AppRoute.Essay && blockId == other.blockId)
