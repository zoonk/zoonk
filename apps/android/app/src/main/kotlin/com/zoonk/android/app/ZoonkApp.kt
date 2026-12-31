package com.zoonk.android.app

import androidx.activity.compose.LocalActivity
import androidx.annotation.DrawableRes
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DrawerDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarDefaults
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.NavigationDrawerItemDefaults
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailDefaults
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.PermanentDrawerSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.adaptive.ExperimentalMaterial3AdaptiveApi
import androidx.compose.material3.adaptive.WindowAdaptiveInfo
import androidx.compose.material3.adaptive.layout.AnimatedPane
import androidx.compose.material3.adaptive.layout.ListDetailPaneScaffold
import androidx.compose.material3.adaptive.layout.PaneAdaptedValue
import androidx.compose.material3.adaptive.layout.ThreePaneScaffoldValue
import androidx.compose.material3.adaptive.navigation3.ListDetailSceneStrategy
import androidx.compose.material3.adaptive.navigation3.rememberListDetailSceneStrategy
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffoldDefaults
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffoldLayout
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteType
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.findRootCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.UriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.scene.SceneStrategy
import androidx.navigation3.ui.NavDisplay
import androidx.navigation3.ui.defaultPopTransitionSpec
import androidx.navigation3.ui.defaultTransitionSpec
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.R
import com.zoonk.android.app.shell.GoalSwitcher
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.ShownFailures
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.account.AccountMenu
import com.zoonk.android.feature.account.VisitorBarLinks
import com.zoonk.android.feature.buddy.BuddyTabIcon
import com.zoonk.android.feature.buddy.buddyTabMissions
import com.zoonk.android.feature.country.LocalCountryCatalog
import com.zoonk.android.feature.feedback.rememberSendFeedback
import com.zoonk.android.feature.maps.LocalBaseMaps
import com.zoonk.android.feature.missions.celebrate
import com.zoonk.android.feature.player.steps.LessonFigure
import com.zoonk.android.feature.search.DrawerSearchBar
import com.zoonk.android.feature.search.LocalAppSearch
import com.zoonk.android.feature.search.SearchHost
import com.zoonk.android.feature.stats.LevelButton
import com.zoonk.android.feature.story.LocalStoryHost
import com.zoonk.android.feature.tutor.LocalTutorDrawing
import com.zoonk.android.feature.update.LocalAppUpdates
import com.zoonk.android.feature.wait.ReadyLessonsHost
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppSection
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.PlaceIcon
import com.zoonk.android.navigation.Requirement
import com.zoonk.android.navigation.StatsPage
import com.zoonk.android.navigation.StudyPlace
import com.zoonk.android.navigation.appEntries
import com.zoonk.android.navigation.gatedEntries
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.navigation.rememberEntries
import com.zoonk.android.navigation.rememberStoryHost
import com.zoonk.android.navigation.screen
import com.zoonk.android.navigation.section
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.android.ui.characters.look
import com.zoonk.android.ui.code.LocalCodeLanguages
import com.zoonk.android.ui.components.Belt
import com.zoonk.android.ui.components.BeltMark
import com.zoonk.android.ui.components.LayoutPart
import com.zoonk.android.ui.components.LocalNotFoundSearch
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.NotFoundSearch
import com.zoonk.android.ui.components.PrivatePictures
import com.zoonk.android.ui.components.Skeleton
import com.zoonk.android.ui.components.SnackbarHost
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.fadingVerticalScroll
import com.zoonk.android.ui.components.layoutAppFrame
import com.zoonk.android.ui.components.layoutPart
import com.zoonk.android.ui.components.rememberWholeWordsStyle
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.LocalBackTargetVisible
import com.zoonk.android.ui.scaffold.LocalShownOnTop
import com.zoonk.android.ui.scaffold.LocalTabRootBar
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.ProvideBarEdge
import com.zoonk.android.ui.scaffold.TabRootBar
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageDirective
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.LearnerSummaryBuddy
import com.zoonk.api.models.LearnerSummaryMissions
import com.zoonk.api.models.LearnerSummaryPlaces
import kotlin.math.roundToInt

@Composable
fun ZoonkApp(
    app: AppContainer,
    link: AppRoute? = null,
    onLinkOpened: () -> Unit = {},
    navigator: AppNavigator = rememberAppNavigator(),
    isAwaitingResult: () -> Boolean = { false },
) {
    val access = app.learnerAccess.collectAsStateWithLifecycle()
    val summary by app.learnerSummary.summary.collectShown()
    val entryProvider = remember(app, navigator) { gatedEntries(appEntries(app, navigator), access, app, navigator) }
    val session by app.sessions.state.collectAsStateWithLifecycle()
    var shown by rememberSaveable(stateSaver = ShownLearner.Saver) { mutableStateOf(ShownLearner()) }

    // As main reloads its tabs when someone signs in: another learner's screens aren't theirs. Logging out closes the
    // learner's screens there and then, on Learn, a visitor's home in a frame with no tabs; an ended session keeps them
    // under its gate for the same learner's return.
    LaunchedEffect(session) {
        val current = session
        if (current is SessionState.SignedIn && shown.startsAnother(current)) navigator.popToRoots(keeping = AppRoute.Login)
        if (current is SessionState.SignedOut && !current.sessionEnded && shown.accountId != null) {
            navigator.popToRoots()
            navigator.showRoot(AppTab.Learn)
        }
        shown = shown.after(current)
    }

    LaunchedEffect(navigator) { snapshotFlow { navigator.currentRoute.screen }.collect { ShownFailures.screen = it } }

    LaunchedEffect(navigator) { for (missions in app.missionMoments.finished) navigator.celebrate(missions) }

    val activity = LocalActivity.current
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) {
        if (activity?.isChangingConfigurations != true && navigator.currentRoute is AppRoute.Stage) navigator.open(AppRoute.Learn)
    }
    LaunchedEffect(link) {
        if (link != null) {
            navigator.openLink(link)
            onLinkOpened()
        }
    }

    val signedIn = access.value.allows(Requirement.Account)
    val visitor = access.value.isVisitor

    val snackbars = rememberWindowSnackbars(app)

    val pictures = remember(session) { PrivatePictures(app.images, (session as? SessionState.SignedIn)?.session) }

    val context = LocalContext.current
    // Text links with no handler of their own open through the same opener as every other link.
    val links =
        remember(context) {
            object : UriHandler {
                override fun openUri(uri: String) = openWebPage(context, uri)
            }
        }

    CompositionLocalProvider(
        LocalTutorDrawing provides { drawing, id -> LessonFigure(drawing, id, navigator) },
        LocalSnackbarHostState provides snackbars,
        LocalSnackbarLayer provides remember { SnackbarLayer() },
        LocalOpenWork provides remember { OpenWork() },
        LocalPrivatePictures provides pictures,
        LocalBaseMaps provides app.baseMaps,
        LocalUriHandler provides links,
        LocalTabRootBar provides rememberTabRootBar(app, navigator),
        LocalEventTracker provides app.analytics,
        LocalAppUpdates provides app.updates,
        LocalCountryCatalog provides app.countries.catalog,
        LocalCodeLanguages provides app.codeLanguages,
        LocalStoryHost provides rememberStoryHost(app, navigator),
    ) {
        UpdateGate(app, navigator, isAwaitingResult) {
            AsksForRating(app, navigator)

            val sendFeedback = rememberSendFeedback(app, "sidebar")

            SearchHost(app, navigator) {
                ReadyLessonsHost(app.readyLessons, app.subscriptions.allowance, navigator, summary.value?.activeGoalId?.toString()) {
                    AppShell(
                        navigator,
                        entryProvider,
                        sendFeedback::open,
                        summary = summary.value.takeIf { signedIn },
                        visitor = visitor,
                    )
                }
            }
        }
    }
}

/**
 * The tab roots' app bar: the goal switcher, level and account menu, which live above the tabs. A visitor's, as
 * main's, has search, where the bar and the rail would end with it, and their links instead.
 */
@Composable
fun rememberTabRootBar(
    app: AppContainer,
    navigator: AppNavigator,
): TabRootBar =
    remember(app, navigator) {
        TabRootBar(
            title = {
                when {
                    !app.isVisitor() -> GoalSwitcher(app, navigator)
                    LocalNavigationSuiteType.current != NavigationSuiteType.NavigationDrawer -> VisitorBarSearch()
                }
            },
            actions = {
                if (app.isVisitor()) {
                    VisitorBarLinks(app, navigator, beside = VISITOR_BAR_SEARCH)
                } else {
                    LevelButton(app, navigator)
                    AccountMenu(app, navigator)
                }
            },
        )
    }

@Composable
private fun AppContainer.isVisitor(): Boolean = learnerAccess.collectAsStateWithLifecycle().value.isVisitor

/** Search at the bar's start, its glyph on the page's margin as main's `edge="start"` puts it. */
@Composable
private fun VisitorBarSearch() {
    val search = LocalAppSearch.current ?: return

    IconButton(onClick = search::open, modifier = Modifier.offset(x = -VISITOR_BAR_SEARCH_INK)) {
        Icon(painterResource(R.drawable.ic_search), contentDescription = stringResource(R.string.navigation_search))
    }
}

/** The search button and the 16dp the bar keeps before its title, which the links leave room for. */
private val VISITOR_BAR_SEARCH = 16.dp + 48.dp

/** The button centers the 24dp glyph in its 48dp, and `ic_search` leaves 4dp blank before its ink. */
private val VISITOR_BAR_SEARCH_INK = (48.dp - 24.dp) / 2 + 4.dp

/** The learner the window last showed, saved with it. */
internal data class ShownLearner(
    val accountId: String? = null,
    val guest: Boolean = false,
) {
    /** A guest who signs in brings their work into the account, so only that change keeps the screens open. */
    fun startsAnother(next: SessionState.SignedIn): Boolean =
        accountId != null && accountId != next.session.accountId && !(guest && !next.isGuest)

    /**
     * A guest whose session ended brings nothing into the next account. Logging out leaves no one: what a visitor opens
     * next is theirs when they sign in.
     */
    fun after(state: SessionState): ShownLearner =
        when (state) {
            is SessionState.SignedIn -> ShownLearner(state.session.accountId, state.isGuest)
            is SessionState.SignedOut -> if (state.sessionEnded) copy(guest = false) else ShownLearner()
            else -> this
        }

    companion object {
        val Saver = listSaver<ShownLearner, Any?>({ listOf(it.accountId, it.guest) }, { ShownLearner(it[0] as String?, it[1] as Boolean) })
    }
}

/** The active goal the window last read, saved with it: a learner can have none, unlike one whose goals aren't read yet. */
private data class ShownGoal(
    val isRead: Boolean = false,
    val id: String? = null,
) {
    companion object {
        val Saver = listSaver<ShownGoal, Any?>({ listOf(it.isRead, it.id) }, { ShownGoal(it[0] as Boolean, it[1] as String?) })
    }
}

/** Every way a goal starts or becomes the active one ends in the summary, so the tabs follow it from there. */
@Composable
private fun FollowsActiveGoal(
    navigator: AppNavigator,
    summary: LearnerSummary?,
) {
    var shown by rememberSaveable(stateSaver = ShownGoal.Saver) { mutableStateOf(ShownGoal()) }
    val current = summary?.let { ShownGoal(isRead = true, id = it.activeGoalId?.toString()) }

    LaunchedEffect(navigator, current) {
        if (current == null) return@LaunchedEffect
        if (shown.isRead && shown != current) navigator.activeGoalChanged()
        shown = current
    }
}

@OptIn(ExperimentalMaterial3AdaptiveApi::class)
@Composable
fun AppShell(
    navigator: AppNavigator,
    entryProvider: (NavKey) -> NavEntry<NavKey>,
    onSendFeedback: () -> Unit,
    summary: LearnerSummary? = null,
    visitor: Boolean = false,
) {
    FollowsActiveGoal(navigator, summary)

    val snackbarAnchors = remember { SnackbarAnchors() }
    val entries =
        navigator.rememberEntries(
            remember(entryProvider, navigator) { { key: NavKey -> entryProvider(key).onItsOwn(key, entryProvider).onTop(key, navigator) } },
        )
    val navigationSuiteType = navigationSuiteType(windowAdaptiveInfo(), navigator, visitor)

    val search = LocalAppSearch.current
    val buddy = summary?.buddy
    val notFoundSearch =
        remember(search, buddy, navigationSuiteType) {
            search?.let {
                NotFoundSearch(buddy?.look() ?: BuddyLook(), navigationSuiteType != NavigationSuiteType.None, it::open)
            }
        }

    CompositionLocalProvider(
        LocalSnackbarAnchors provides snackbarAnchors,
        LocalNavigationSuiteType provides navigationSuiteType,
        LocalNotFoundSearch provides notFoundSearch,
    ) {
        Surface(modifier = Modifier.layoutAppFrame()) {
            NavigationSuiteScaffoldLayout(
                navigationSuite = {
                    AppNavigationSuite(navigator, navigationSuiteType, summary, visitor, onSendFeedback)
                },
                navigationSuiteType = navigationSuiteType,
            ) {
                var contentBottom by remember { mutableFloatStateOf(0f) }
                var underContent by remember { mutableIntStateOf(0) }

                BoxWithConstraints(
                    Modifier
                        // The keyboard covers the navigation bar, so a page rises over it only by what's left of its height.
                        .consumeWindowInsets(navigationSuiteInsets(navigationSuiteType).union(WindowInsets(bottom = underContent)))
                        .onGloballyPositioned {
                            contentBottom = it.boundsInRoot().bottom
                            underContent = it.findRootCoordinates().size.height - contentBottom.roundToInt()
                        },
                ) {
                    val directive = pageDirective(maxWidth)
                    val beside = directive.maxHorizontalPartitions > 1 && entries.hasLeadingList()
                    CompositionLocalProvider(LocalBackTargetVisible provides beside) {
                        NavDisplay(
                            entries = entries,
                            // A list and its detail split as a page and its aside do, so they meet at an unfolded book's fold.
                            sceneStrategies = listOf(listLed(rememberListDetailSceneStrategy(directive = directive))),
                            transitionSpec = {
                                if (navigator.isSwitchingTabs) NO_TRANSITION else defaultTransitionSpec<NavKey>()(this)
                            },
                            popTransitionSpec = {
                                if (navigator.isSwitchingTabs) NO_TRANSITION else defaultPopTransitionSpec<NavKey>()(this)
                            },
                            onBack = { navigator.back() },
                        )
                    }

                    // A task's scaffold shows them over its action bar instead.
                    if (!navigator.isTaskOpen) {
                        ShellSnackbarHost(snackbarAnchors, { contentBottom }, Modifier.align(Alignment.BottomCenter))
                    }
                }
            }
        }
    }
}

@Composable
private fun ShellSnackbarHost(
    anchors: SnackbarAnchors,
    contentBottom: () -> Float,
    modifier: Modifier = Modifier,
) {
    val anchorTop = anchors.highest
    val lift =
        if (anchorTop == null) {
            Modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom))
        } else {
            Modifier.padding(bottom = with(LocalDensity.current) { (contentBottom() - anchorTop).coerceAtLeast(0f).toDp() })
        }

    SnackbarHost(
        hostState = LocalSnackbarHostState.current,
        modifier = modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal)).then(lift),
    )
}

/**
 * Material's list-detail scene where a list leads it. A detail opened on its own (Subscription from
 * the account menu) is a page of its own: Material would lay it beside an empty list.
 */
private fun <T : Any> listLed(listDetail: SceneStrategy<T>): SceneStrategy<T> =
    SceneStrategy { entries ->
        if (entries.hasLeadingList()) with(listDetail) { calculateScene(entries) } else null
    }

private fun List<NavEntry<*>>.hasLeadingList(): Boolean =
    takeLastWhile { PANE_ROLE in it.metadata }.any { it.metadata[PANE_ROLE]?.javaClass == LIST_ROLE }

/**
 * A list or its detail shown on its own, where only one pane fits (as with large text) or for a
 * detail opened on its own (Help from the account menu), which Navigation 3 shows across the window.
 * Across an unfolded book's fold a settings page faces the settings list, as main shows its settings
 * tabs over every settings page, and anything else keeps to the page before the fold, as other
 * one-column screens do. Beside each other, the fold crosses neither.
 */
private fun NavEntry<NavKey>.onItsOwn(
    key: NavKey,
    entryProvider: (NavKey) -> NavEntry<NavKey>,
): NavEntry<NavKey> {
    if (PANE_ROLE !in metadata) return this
    val entry = this
    val hub = AppRoute.Settings.takeIf { key != it && (key as? AppRoute)?.section == AppSection.Settings }

    return NavEntry(key, contentKey, metadata) {
        if (hub == null) {
            CompositionLocalProvider(LocalBackTargetVisible provides false) {
                BeforeFold { beforeFold -> Box(beforeFold.fillMaxSize()) { entry.Content() } }
            }
        } else {
            val list = remember { entryProvider(hub) }
            BesideItsListAtFold(
                list = {
                    CompositionLocalProvider(LocalShownOnTop provides false, LocalBackTargetVisible provides false) { list.Content() }
                },
            ) { beside ->
                val listIsParent = key !is AppRoute.ProfileQuestionEdit
                CompositionLocalProvider(LocalBackTargetVisible provides (listIsParent && (beside || LocalBackTargetVisible.current))) {
                    entry.Content()
                }
            }
        }
    }
}

/** The screen the learner went to last, whose title takes their focus; switching tabs leaves it on the tab. */
private fun NavEntry<NavKey>.onTop(
    key: NavKey,
    navigator: AppNavigator,
): NavEntry<NavKey> {
    val entry = this
    return NavEntry(key, contentKey, metadata) {
        CompositionLocalProvider(LocalShownOnTop provides (navigator.currentRoute == key && !navigator.isSwitchingTabs)) {
            ProvideBarEdge { entry.Content() }
        }
    }
}

/** [detail] keeps one place whether or not [list] shows beside it, so what it holds stays as the book opens or closes. */
@OptIn(ExperimentalMaterial3AdaptiveApi::class)
@Composable
private fun BesideItsListAtFold(
    list: @Composable () -> Unit,
    detail: @Composable (beside: Boolean) -> Unit,
) {
    var span by remember { mutableStateOf<PageSpan?>(null) }

    BoxWithConstraints(Modifier.onPageSpan { span = it }) {
        val directive = pageDirective(maxWidth, span, atFoldOnly = true)

        ListDetailPaneScaffold(
            directive = directive,
            value =
                ThreePaneScaffoldValue(
                    primary = PaneAdaptedValue.Expanded,
                    secondary = if (directive.maxHorizontalPartitions > 1) PaneAdaptedValue.Expanded else PaneAdaptedValue.Hidden,
                    tertiary = PaneAdaptedValue.Hidden,
                ),
            listPane = { AnimatedPane { list() } },
            detailPane = { AnimatedPane { detail(directive.maxHorizontalPartitions > 1) } },
        )
    }
}

// Material keeps its pane roles' metadata types to itself, so its list's are read off listPane().
@OptIn(ExperimentalMaterial3AdaptiveApi::class)
private val LIST_METADATA = ListDetailSceneStrategy.listPane()
private val PANE_ROLE = LIST_METADATA.keys.single()
private val LIST_ROLE = LIST_METADATA.values.single().javaClass

/** A tab switch shows the other tab at once, as everyday screens stay still. */
private val NO_TRANSITION = ContentTransform(EnterTransition.None, ExitTransition.None)

/**
 * Material's choice for the window (a bar on compact windows and tabletop, a rail elsewhere), with
 * a drawer where a large window has the height for one and still leaves two panes beside it: on an
 * unfolded foldable a drawer would take most of the fold's first side. Tasks hide it, and so do
 * onboarding and a visitor's frame where there's no drawer, as main hides its tab bar under `lg`.
 */
private fun navigationSuiteType(
    adaptiveInfo: WindowAdaptiveInfo,
    navigator: AppNavigator,
    visitor: Boolean,
): NavigationSuiteType {
    val sizeClass = adaptiveInfo.windowSizeClass
    val default = NavigationSuiteScaffoldDefaults.calculateFromAdaptiveInfo(adaptiveInfo)
    val type =
        if (default == NavigationSuiteType.NavigationRail &&
            sizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_LARGE_LOWER_BOUND) &&
            sizeClass.isHeightAtLeastBreakpoint(WindowSizeClass.HEIGHT_DP_MEDIUM_LOWER_BOUND)
        ) {
            NavigationSuiteType.NavigationDrawer
        } else {
            default
        }

    return when {
        navigator.isTaskOpen -> NavigationSuiteType.None
        type == NavigationSuiteType.NavigationDrawer -> type
        visitor || navigator.currentRoute.section == AppSection.Onboarding -> NavigationSuiteType.None
        else -> type
    }
}

/** The insets the navigation container already pads for, so the pages beside it don't again. */
@Composable
private fun navigationSuiteInsets(navigationSuiteType: NavigationSuiteType): WindowInsets =
    when (navigationSuiteType) {
        NavigationSuiteType.NavigationBar -> NavigationBarDefaults.windowInsets.only(WindowInsetsSides.Bottom)
        NavigationSuiteType.NavigationRail -> NavigationRailDefaults.windowInsets.only(WindowInsetsSides.Start)
        NavigationSuiteType.NavigationDrawer -> DrawerDefaults.windowInsets.only(WindowInsetsSides.Start)
        else -> WindowInsets(0)
    }

/**
 * As main's sidebar does, the drawer lists what Practice holds in the tab's place, marks the one
 * shown, and starts with search. The bar and the rail end with search, as main's tab bar does: it opens search
 * and is never the current tab. A visitor's drawer lists the catalog and the prices instead of a
 * learner's pages.
 */
@Composable
private fun AppNavigationSuite(
    navigator: AppNavigator,
    navigationSuiteType: NavigationSuiteType,
    summary: LearnerSummary?,
    visitor: Boolean,
    onSendFeedback: () -> Unit,
) {
    val route = navigator.currentRoute
    val buddy = summary?.buddy
    val pendingBuddy = buddy == null && !visitor
    val missions = buddyTabMissions(summary?.missions)
    val search = LocalAppSearch.current
    val searchLabel = stringResource(R.string.navigation_search)
    val labels = AppTab.entries.map { it.title(buddy) } + listOfNotNull(searchLabel.takeIf { search != null })
    // As main's tab bar, a page of its own (settings, statistics, a Study place, the catalog) marks no tab.
    val markedTab = navigator.selectedTab.takeUnless { route.marksNoTab }

    when (navigationSuiteType) {
        NavigationSuiteType.NavigationBar -> {
            BoxWithConstraints {
                val itemWidth = (maxWidth - BAR_ITEM_GAP * (labels.size - 1)) / labels.size
                val labelStyle = rememberWholeWordsStyle(labels, MaterialTheme.typography.labelMedium, itemWidth)

                NavigationBar {
                    AppTab.entries.forEachIndexed { index, tab ->
                        val isSelected = tab == markedTab

                        NavigationBarItem(
                            selected = isSelected,
                            onClick = { navigator.select(tab) },
                            icon = { TabIcon(tab, isSelected, buddy, summary?.missions, pendingBuddy) },
                            modifier = Modifier.missionsState(tab, missions),
                            label = { TabTitle(tab, labels[index], pendingBuddy) { WholeWordsText(labels[index], labelStyle) } },
                        )
                    }

                    if (search != null) {
                        NavigationBarItem(
                            selected = false,
                            onClick = search::open,
                            icon = { NavigationIcon(R.drawable.ic_search) },
                            label = { WholeWordsText(searchLabel, labelStyle) },
                        )
                    }
                }
            }
        }

        NavigationSuiteType.NavigationRail -> {
            val labelStyle = rememberWholeWordsStyle(labels, MaterialTheme.typography.labelMedium, RAIL_LABEL_WIDTH)

            NavigationRail {
                AppTab.entries.forEachIndexed { index, tab ->
                    val isSelected = tab == markedTab

                    NavigationRailItem(
                        selected = isSelected,
                        onClick = { navigator.select(tab) },
                        icon = { TabIcon(tab, isSelected, buddy, summary?.missions, pendingBuddy) },
                        modifier = Modifier.missionsState(tab, missions),
                        label = { TabTitle(tab, labels[index], pendingBuddy) { WholeWordsText(labels[index], labelStyle) } },
                    )
                }

                if (search != null) {
                    NavigationRailItem(
                        selected = false,
                        onClick = search::open,
                        icon = { NavigationIcon(R.drawable.ic_search) },
                        label = { WholeWordsText(searchLabel, labelStyle) },
                    )
                }
            }
        }

        NavigationSuiteType.NavigationDrawer -> {
            val shownPlace = StudyPlace.entries.firstOrNull { it.isShowing(route) }

            PermanentDrawerSheet {
                DrawerSearchBar(Modifier.padding(NavigationDrawerItemDefaults.ItemPadding).padding(top = 12.dp))

                Column(
                    modifier =
                        Modifier
                            .layoutPart(LayoutPart.NAVIGATION, LayoutPart.Part.Group)
                            .weight(1f)
                            .fadingVerticalScroll(rememberScrollState())
                            .padding(vertical = 12.dp),
                ) {
                    if (visitor) {
                        DrawerVisitorLinks(navigator)
                    } else {
                        AppTab.entries.filter { it != AppTab.Practice }.forEach { tab ->
                            val isSelected = tab == markedTab && shownPlace == null
                            DrawerItem(
                                label = tab.title(buddy),
                                pending = tab == AppTab.Buddy && pendingBuddy,
                                icon = { TabIcon(tab, isSelected, buddy, summary?.missions, pendingBuddy) },
                                selected = isSelected,
                                modifier = Modifier.missionsState(tab, missions),
                            ) { navigator.select(tab) }
                        }

                        DrawerLearnerPlaces(navigator, summary, shownPlace)
                    }
                }

                DrawerAction(
                    stringResource(R.string.feedback_send_feedback),
                    R.drawable.ic_feedback,
                    Modifier.padding(bottom = 12.dp),
                    onSendFeedback,
                )
            }
        }

        else -> {}
    }
}

/** Main's `VisitorSideLinks`: what someone without a session can open, where a learner has their tabs. */
@Composable
private fun DrawerVisitorLinks(navigator: AppNavigator) {
    val route = navigator.currentRoute
    val inCatalog = route.section == AppSection.Catalog

    DrawerItem(stringResource(R.string.navigation_courses), { NavigationIcon(R.drawable.ic_grid_view) }, inCatalog) {
        navigator.open(AppRoute.Catalog())
    }
    DrawerItem(
        stringResource(R.string.account_menu_pricing),
        { NavigationIcon(R.drawable.ic_sell) },
        route == AppRoute.Subscription,
    ) {
        navigator.open(AppRoute.Subscription)
    }
}

/** Main's sidebar's groups: what Practice holds, under its name, and Statistics. */
@Composable
private fun DrawerLearnerPlaces(
    navigator: AppNavigator,
    summary: LearnerSummary?,
    shownPlace: StudyPlace?,
) {
    DrawerHeading(stringResource(R.string.navigation_practice))

    StudyPlace.entries.filter { it.isListed(summary?.places, shownPlace) }.forEach { place ->
        val isSelected = place == shownPlace
        DrawerItem(stringResource(place.label), { NavigationIcon(place.icon.drawable(isSelected)) }, isSelected) {
            navigator.open(place.route)
        }
    }

    DrawerHeading(stringResource(R.string.navigation_statistics))

    StatsPage.entries.drop(1).forEach { page ->
        val isSelected = page.route == navigator.currentRoute

        val belt = summary?.level?.takeIf { page == StatsPage.Level }?.let { Belt.fromKey(it.color.value) }
        DrawerItem(
            stringResource(page.label),
            {
                when {
                    belt != null -> BeltMark(belt, Modifier.width(24.dp))
                    page == StatsPage.Level && summary == null -> Skeleton(Modifier.size(24.dp), RoundedCornerShape(4.dp))
                    else -> NavigationIcon(page.icon.drawable(isSelected))
                }
            },
            isSelected,
        ) {
            navigator.open(page.route)
        }
    }
}

@Composable
private fun DrawerHeading(text: String) {
    Text(
        text = text,
        style = MaterialTheme.typography.titleSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier =
            Modifier
                .padding(start = 28.dp, end = 28.dp, top = 16.dp, bottom = 8.dp)
                .semantics { heading() },
    )
}

@Composable
private fun DrawerItem(
    label: String,
    icon: @Composable () -> Unit,
    selected: Boolean,
    modifier: Modifier = Modifier,
    pending: Boolean = false,
    onClick: () -> Unit,
) {
    NavigationDrawerItem(
        label = { PendingTitle(label, pending) { NavigationLabel(label) } },
        selected = selected,
        onClick = onClick,
        icon = { NavigationMark(icon) },
        modifier = modifier.navigationRow().padding(NavigationDrawerItemDefaults.ItemPadding),
    )
}

/** A drawer row that opens something over the page rather than a place, so it reads as a button, not a tab. */
@Composable
private fun DrawerAction(
    label: String,
    @DrawableRes icon: Int,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Surface(
        onClick = onClick,
        modifier =
            modifier
                .navigationRow()
                .padding(NavigationDrawerItemDefaults.ItemPadding)
                .fillMaxWidth()
                .heightIn(min = 56.dp)
                .semantics { role = Role.Button },
        shape = CircleShape,
        color = Color.Transparent,
        contentColor = MaterialTheme.colorScheme.onSurfaceVariant,
    ) {
        Row(
            Modifier.padding(start = 16.dp, end = 24.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            NavigationMark { NavigationIcon(icon) }
            NavigationLabel(label)
        }
    }
}

private fun Modifier.navigationRow(): Modifier = layoutPart(LayoutPart.NAVIGATION, LayoutPart.Part.Row)

@Composable
private fun NavigationMark(icon: @Composable () -> Unit) {
    Box(Modifier.layoutPart(LayoutPart.NAVIGATION, LayoutPart.Part.Mark)) { icon() }
}

@Composable
private fun NavigationLabel(label: String) {
    WholeWordsText(label, LocalTextStyle.current, Modifier.layoutPart(LayoutPart.NAVIGATION, LayoutPart.Part.Label))
}

/** The buddy's tab carries the name the learner gave it; until the summary says it, the tab's own name, for TalkBack. */
@Composable
private fun AppTab.title(buddy: LearnerSummaryBuddy?): String {
    if (this != AppTab.Buddy || buddy == null) return stringResource(label)
    return buddyName(BuddyKind.of(buddy.kind.value), buddy.name)
}

/** Pages main's phone tab bar marks no tab for: a page the sidebar lists on its own, settings and the catalog. */
private val AppRoute.marksNoTab: Boolean
    get() =
        isOutsideTabs ||
            section == AppSection.Settings ||
            section == AppSection.Catalog ||
            StudyPlace.Mistakes.isShowing(this) ||
            StudyPlace.Speaking.isShowing(this) ||
            StudyPlace.Lessons.isShowing(this)

/** Material's gap between the navigation bar's items. */
private val BAR_ITEM_GAP = 8.dp

/** The room under a rail item's icon for its label. */
private val RAIL_LABEL_WIDTH = 72.dp

/**
 * Pages main's sidebar marks no tab for: the statistics, onboarding (a goal's start and setup), and the collection and
 * certificates its menus open.
 */
private val AppRoute.isOutsideTabs: Boolean
    get() =
        section == AppSection.Statistics ||
            section == AppSection.Onboarding ||
            this == AppRoute.Collection ||
            this == AppRoute.Certificates ||
            this is AppRoute.Certificate ||
            this is AppRoute.ClaimedCertificates

/**
 * Mock exam, Exam, Speaking and Your lessons are listed only for a goal that has them. Mind maps is every learner's, who can
 * make maps of their own. Your lessons stays while it's [shown]: removing the last lesson there takes it away once the learner
 * leaves.
 */
private fun StudyPlace.isListed(
    places: LearnerSummaryPlaces?,
    shown: StudyPlace?,
): Boolean =
    when (this) {
        StudyPlace.Lessons -> places?.lessons == true || shown == this
        StudyPlace.MockExam, StudyPlace.Exam -> places?.exam == true
        StudyPlace.Speaking -> places?.speaking == true
        StudyPlace.Mistakes, StudyPlace.MindMaps -> true
    }

private fun PlaceIcon.drawable(selected: Boolean) = if (selected) selectedIcon else icon

/** The buddy's tab wears the learner's buddy, and holds its room with a placeholder until the summary says which, as main does. */
@Composable
private fun TabIcon(
    tab: AppTab,
    selected: Boolean,
    buddy: LearnerSummaryBuddy?,
    missions: LearnerSummaryMissions?,
    pending: Boolean,
) {
    when {
        tab == AppTab.Buddy && buddy != null -> BuddyTabIcon(buddy, missions)
        tab == AppTab.Buddy && pending -> Skeleton(Modifier.size(24.dp), CircleShape)
        else -> NavigationIcon(tab.icon.drawable(selected))
    }
}

@Composable
private fun TabTitle(
    tab: AppTab,
    label: String,
    pendingBuddy: Boolean,
    content: @Composable () -> Unit,
) = PendingTitle(label, tab == AppTab.Buddy && pendingBuddy, content)

/** The title's room, with its words hidden under a placeholder; TalkBack still reads [label]. */
@Composable
private fun PendingTitle(
    label: String,
    pending: Boolean,
    content: @Composable () -> Unit,
) {
    if (!pending) return content()

    Box(Modifier.clearAndSetSemantics { contentDescription = label }, contentAlignment = Alignment.Center) {
        Box(Modifier.alpha(0f)) { content() }
        Skeleton(Modifier.matchParentSize().padding(vertical = 3.dp), RoundedCornerShape(4.dp))
    }
}

/** Material's items hide their icon from TalkBack, so the item itself says the missions after its name, as main does. */
private fun Modifier.missionsState(
    tab: AppTab,
    missions: String?,
): Modifier = if (tab == AppTab.Buddy && missions != null) semantics { stateDescription = missions } else this

/** Navigation icons are decorative: the item's label names the destination. */
@Composable
private fun NavigationIcon(
    @DrawableRes icon: Int,
) {
    Icon(painterResource(icon), contentDescription = null)
}
