package com.zoonk.android.feature.search

import androidx.annotation.DrawableRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.session.StopRef
import com.zoonk.android.feature.session.stopTitle
import com.zoonk.android.feature.session.toStopKind
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.PlaceIcon
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.api.models.CatalogSearchResponse
import com.zoonk.api.models.ExamMockSummary
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.LearnerSummaryBuddy
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PathSyllabus
import com.zoonk.api.models.PersonSummary
import java.text.Normalizer
import java.util.Locale
import java.util.UUID

internal sealed interface SearchAction {
    data class Open(
        val route: AppRoute,
    ) : SearchAction

    data class ShowTab(
        val tab: AppTab,
    ) : SearchAction

    data class SwitchGoal(
        val goalId: UUID,
    ) : SearchAction

    data object SignOut : SearchAction

    data object SendFeedback : SearchAction

    /** Main's Continue: opens the goal's next stop itself, as a tap on Learn does. */
    data class Continue(
        val stop: StopRef,
    ) : SearchAction
}

/** [keywords] and [detail] are searched with the label. [meta] sits at the row's end; [face] draws the buddy in place of [icon]. */
internal data class SearchItem(
    val id: String,
    val label: String,
    val action: SearchAction,
    @param:DrawableRes val icon: Int,
    val detail: String? = null,
    val keywords: String = "",
    val meta: String? = null,
    val face: LearnerSummaryBuddy? = null,
) {
    val searchValue: String get() = listOfNotNull(label, keywords, detail).joinToString(" ")
}

internal data class SearchGroup(
    val id: String,
    val label: String,
    val items: List<SearchItem>,
)

/** What search reads besides the words: the learner (null for a visitor) and what the server found. */
internal data class SearchSources(
    val summary: LearnerSummary?,
    val signedIn: Boolean,
    val catalog: CatalogSearchResponse?,
    val people: List<PersonSummary>,
    val syllabus: PathSyllabus?,
    val mocks: List<ExamMockSummary>,
)

/** Main's `normalizeString`: case-insensitive, Latin accents (U+0300–U+036F) dropped, spaces collapsed. */
internal fun normalizeSearch(text: String): String =
    Normalizer
        .normalize(text, Normalizer.Form.NFD)
        .replace(COMBINING_ACCENTS, "")
        .lowercase()
        .replace(SPACES, " ")
        .trim()

internal fun matchesSearch(
    query: String,
    value: String,
): Boolean = normalizeSearch(query).let { it.isEmpty() || normalizeSearch(value).contains(it) }

/** Main's palette groups: the learner's actions and places (or a visitor's pages), what the query found, then help and a fallback. */
@Composable
internal fun searchGroups(
    query: String,
    sources: SearchSources,
): List<SearchGroup> {
    val searching = query.isNotBlank()
    val summary = sources.summary
    val learner = sources.signedIn
    val isLoggedIn = summary?.identity?.isAnonymous == false
    val active = summary?.goals?.firstOrNull { it.isActive }
    val canAskBuddy = active != null && active.kind != LearnerSummaryGoal.Kind.EXPLAIN
    val buddy = summary?.buddy?.let { buddyName(BuddyKind.of(it.kind.value), it.name) }
    val settings = settingsItems(isLoggedIn)

    val general =
        if (learner) {
            learnerGroups(summary, searching, canAskBuddy, buddy, settings)
        } else {
            listOf(visitorPages(searching, settings))
        }

    val searched =
        if (searching) {
            val plan = planGroup(query, sources.syllabus)
            listOf(
                plan,
                mocksGroup(query, sources.mocks),
                peopleGroup(sources.people),
                brandsGroup(sources.catalog),
                catalogGroup(query, sources.catalog, plan.items.map { it.id }.toSet()),
            )
        } else {
            emptyList()
        }

    // A learner reaches their account and the help pages from the avatar's menu: here they're found by name.
    val showsAccount = searching || !learner
    val sendFeedback =
        SearchItem(
            "send-feedback",
            stringResource(R.string.feedback_send_feedback),
            SearchAction.SendFeedback,
            R.drawable.ic_feedback,
            keywords = stringResource(R.string.search_send_feedback_keywords),
        )
    val help =
        listOfNotNull(
            SearchGroup(
                "account",
                stringResource(R.string.search_group_account),
                listOfNotNull(
                    SearchItem(
                        "logout",
                        stringResource(R.string.search_log_out),
                        SearchAction.SignOut,
                        R.drawable.ic_logout,
                    ).takeIf { isLoggedIn },
                ),
            ).takeIf { showsAccount },
            SearchGroup(
                "help",
                stringResource(if (showsAccount) R.string.app_name else R.string.search_group_help),
                if (showsAccount) {
                    listOf(
                        SearchItem(
                            "blog",
                            stringResource(R.string.search_blog),
                            SearchAction.Open(AppRoute.Blog),
                            R.drawable.ic_article,
                        ),
                        sendFeedback,
                        SearchItem(
                            "support",
                            stringResource(R.string.search_help),
                            SearchAction.Open(AppRoute.Help),
                            R.drawable.ic_help,
                        ),
                    )
                } else {
                    listOf(sendFeedback)
                },
            ),
        )

    val fallback = if (searching) fallbackGroup(query.trim(), learner, canAskBuddy, buddy) else null

    return (filtered(general, query) + searched + filtered(help, query) + listOfNotNull(fallback)).filter { it.items.isNotEmpty() }
}

/**
 * Across an unfolded book's fold, as on the open iPhone Duo: what the learner can do on the page
 * before it and the places to go on the page after it; with a query, the learner's own matches
 * before it and the catalog and the ways to ask after it, the ways to ask leading when nothing of
 * the learner's matches.
 */
internal fun spreadGroups(
    groups: List<SearchGroup>,
    searching: Boolean,
): Pair<List<SearchGroup>, List<SearchGroup>> {
    val (after, before) = groups.partition { it.id in if (searching) ASKED_GROUPS else PLACE_GROUPS }
    return if (searching && before.isEmpty()) after.partition { it.id == FALLBACK_GROUP } else before to after
}

private fun filtered(
    groups: List<SearchGroup>,
    query: String,
) = groups.map { group -> group.copy(items = group.items.filter { matchesSearch(query, it.searchValue) }) }

/** Main's `useContinueItem`: the active goal's next stop by its own name, as Learn's tile names it, with its minutes. */
@Composable
private fun continueItem(
    summary: LearnerSummary?,
    locale: Locale,
): SearchItem? {
    val next = summary?.next ?: return null
    val goalId = summary.activeGoalId ?: return null
    val kind = next.kind.toStopKind() ?: return null
    return SearchItem(
        "continue",
        stopTitle(kind, next.title, next.number?.toInt(), next.easier == true),
        SearchAction.Continue(StopRef(goalId, next.key)),
        R.drawable.ic_play_arrow,
        meta = next.minutes?.takeIf { it > 0 }?.let { formatMinutes(it.toInt(), locale) },
    )
}

@Composable
private fun learnerGroups(
    summary: LearnerSummary?,
    searching: Boolean,
    canAskBuddy: Boolean,
    buddy: String?,
    settings: List<SearchItem>,
): List<SearchGroup> {
    val locale = currentLocale()
    val places = summary?.places
    val activeGoalId = summary?.activeGoalId ?: summary?.goals?.firstOrNull()?.id

    val actions =
        listOfNotNull(
            continueItem(summary, locale),
            SearchItem(
                "mock",
                stringResource(R.string.search_take_mock),
                SearchAction.Open(AppRoute.MockChooser),
                PlaceIcon.MockExam.icon,
                stringResource(R.string.search_take_mock_detail),
            ).takeIf { places?.exam == true },
            SearchItem(
                "practice-mistakes",
                stringResource(R.string.search_practice_mistakes),
                SearchAction.Open(AppRoute.MistakePractice()),
                PlaceIcon.Mistakes.icon,
            ).takeIf { places?.mistakes == true },
            buddy
                ?.let {
                    SearchItem(
                        "ask",
                        stringResource(R.string.search_ask_buddy, it),
                        SearchAction.Open(AppRoute.Buddy()),
                        R.drawable.ic_chat_bubble,
                    )
                }?.takeIf { !searching && canAskBuddy },
            SearchItem("start", stringResource(R.string.search_start_new_goal), SearchAction.Open(AppRoute.StartGoal()), R.drawable.ic_add)
                .takeIf { searching },
        )

    val goTo =
        listOfNotNull(
            SearchItem("learn", stringResource(R.string.navigation_learn), SearchAction.ShowTab(AppTab.Learn), PlaceIcon.Learn.icon),
            SearchItem("stages", stringResource(R.string.navigation_plan), SearchAction.Open(AppRoute.Plan()), R.drawable.ic_map),
            SearchItem(
                "practice",
                stringResource(R.string.navigation_practice),
                SearchAction.ShowTab(AppTab.Practice),
                PlaceIcon.Practice.icon,
            ),
            buddy?.let {
                SearchItem(
                    "buddy",
                    it,
                    SearchAction.ShowTab(AppTab.Buddy),
                    PlaceIcon.Buddy.icon,
                    keywords = stringResource(R.string.search_buddy_keyword),
                    face = summary?.buddy,
                )
            },
            SearchItem(
                "collection",
                stringResource(R.string.collection_title),
                SearchAction.Open(AppRoute.Collection),
                R.drawable.ic_eyeglasses,
                keywords =
                    listOf(
                        stringResource(R.string.buddy_glasses),
                        stringResource(R.string.collection_challenge_wins),
                        stringResource(R.string.search_collection_keywords),
                    ).joinToString(" "),
            ).takeIf { buddy != null },
            SearchItem(
                "mistakes",
                stringResource(R.string.search_mistakes_notebook),
                SearchAction.Open(AppRoute.Mistakes),
                PlaceIcon.Mistakes.icon,
            ),
            SearchItem(
                "lessons",
                stringResource(R.string.navigation_lessons),
                SearchAction.Open(AppRoute.Lessons()),
                PlaceIcon.Lessons.icon,
            ).takeIf { places?.lessons == true },
            SearchItem(
                "certificates",
                stringResource(R.string.certificates_title),
                SearchAction.Open(AppRoute.Certificates),
                PlaceIcon.Certificates.icon,
            ),
            SearchItem("exam", stringResource(R.string.navigation_exam), SearchAction.Open(AppRoute.Exam()), PlaceIcon.Exam.icon).takeIf {
                places?.exam ==
                    true
            },
            SearchItem(
                "speaking",
                stringResource(R.string.navigation_speaking),
                SearchAction.Open(AppRoute.Speaking()),
                PlaceIcon.Speaking.icon,
            ).takeIf { places?.speaking == true },
            SearchItem(
                "mind-maps",
                stringResource(R.string.navigation_mind_maps),
                SearchAction.Open(AppRoute.MindMaps()),
                PlaceIcon.MindMaps.icon,
            ).takeIf { places?.mindMaps == true },
            brandsItem(),
            SearchItem(
                "stats",
                stringResource(R.string.navigation_statistics),
                SearchAction.Open(AppRoute.Statistics),
                PlaceIcon.Statistics.icon,
            ),
            SearchItem(
                "courses",
                stringResource(R.string.catalog_title),
                SearchAction.Open(AppRoute.Catalog()),
                R.drawable.ic_grid_view,
            ).takeIf {
                searching
            },
        ) + if (searching) settings else emptyList()

    val goals = summary?.goals.orEmpty()
    val otherGoals =
        goals
            .filter { it.kind != LearnerSummaryGoal.Kind.EXPLAIN && it.id != activeGoalId }
            .map {
                SearchItem(
                    "goal-${it.id}",
                    stringResource(R.string.search_switch_goal, it.displayName),
                    SearchAction.SwitchGoal(it.id),
                    R.drawable.ic_swap_horiz,
                    keywords = it.title,
                )
            }
    val explanations =
        if (searching) {
            goals
                .filter { it.kind == LearnerSummaryGoal.Kind.EXPLAIN }
                .reversed()
                .map {
                    SearchItem(
                        "explanation-${it.id}",
                        it.displayName,
                        SearchAction.Open(AppRoute.Explain(it.id.toString())),
                        R.drawable.ic_lightbulb,
                    )
                }
        } else {
            emptyList()
        }

    return listOf(
        SearchGroup("actions", stringResource(R.string.search_group_actions), actions),
        SearchGroup("pages", stringResource(R.string.search_group_go_to), goTo),
        SearchGroup("goals", stringResource(R.string.search_group_goals), otherGoals),
        SearchGroup("explanations", stringResource(R.string.search_group_explanations), explanations),
    )
}

@Composable
private fun visitorPages(
    searching: Boolean,
    settings: List<SearchItem>,
): SearchGroup =
    SearchGroup(
        "pages",
        stringResource(R.string.search_group_go_to),
        listOf(
            SearchItem("home", stringResource(R.string.search_home), SearchAction.ShowTab(AppTab.Learn), R.drawable.ic_home),
            SearchItem("courses", stringResource(R.string.catalog_title), SearchAction.Open(AppRoute.Catalog()), R.drawable.ic_grid_view),
            brandsItem(),
            SearchItem("start", stringResource(R.string.search_start_goal), SearchAction.Open(AppRoute.StartGoal()), R.drawable.ic_add),
        ) + (if (searching) settings else emptyList()) +
            listOf(
                SearchItem(
                    "pricing",
                    stringResource(R.string.search_pricing),
                    SearchAction.Open(AppRoute.Subscription),
                    R.drawable.ic_sell,
                ),
                SearchItem("login", stringResource(R.string.search_log_in), SearchAction.Open(AppRoute.Login), R.drawable.ic_login),
            ),
    )

@Composable
private fun brandsItem() =
    SearchItem("brands", stringResource(R.string.navigation_brands), SearchAction.Open(AppRoute.Brands), PlaceIcon.Brands.icon)

@Composable
private fun settingsItems(isLoggedIn: Boolean): List<SearchItem> {
    val keyword = stringResource(R.string.search_settings)

    return listOfNotNull(
        SearchItem("settings", keyword, SearchAction.Open(AppRoute.Settings), R.drawable.ic_settings),
        SearchItem(
            "ownPage",
            stringResource(R.string.people_your_page),
            SearchAction.Open(AppRoute.Person()),
            R.drawable.ic_account_circle,
        ).takeIf { isLoggedIn },
        SearchItem(
            "profile",
            stringResource(R.string.search_profile),
            SearchAction.Open(AppRoute.Profile),
            R.drawable.ic_badge,
            keywords = keyword,
        ).takeIf { isLoggedIn },
        SearchItem(
            "aboutYou",
            stringResource(R.string.profile_questions_title),
            SearchAction.Open(AppRoute.AboutYou),
            R.drawable.ic_person,
            keywords = "$keyword ${stringResource(R.string.search_memory)} ${stringResource(R.string.settings_how_you_learn)}",
        ).takeIf { isLoggedIn },
        SearchItem(
            "subscription",
            stringResource(R.string.search_subscription),
            SearchAction.Open(AppRoute.Subscription),
            R.drawable.ic_diamond,
            keywords = keyword,
        ).takeIf { isLoggedIn },
        SearchItem(
            "appearance",
            stringResource(R.string.search_preferences),
            SearchAction.Open(AppRoute.Preferences),
            R.drawable.ic_palette,
            keywords = keyword + " " + stringResource(R.string.search_appearance),
        ),
        SearchItem(
            "reminders",
            stringResource(R.string.reminders_title),
            SearchAction.Open(AppRoute.Reminders),
            R.drawable.ic_notifications,
            keywords = keyword,
        ),
        SearchItem(
            "language",
            stringResource(R.string.search_language),
            SearchAction.Open(AppRoute.Preferences),
            R.drawable.ic_translate,
            keywords = keyword,
        ),
    )
}

/** A chapter whose lessons are still being written has no page yet. */
@Composable
private fun planGroup(
    query: String,
    syllabus: PathSyllabus?,
): SearchGroup {
    val subjects = syllabus?.subjects.orEmpty()
    val language = syllabus?.goal?.kind?.value == "language"
    val subjectItems =
        subjects
            .filter { matchesSearch(query, "${it.name} ${it.shortName}") }
            .take(MAX_PLAN_SUBJECTS)
            .map { SearchItem("subject-${it.key}", it.name, SearchAction.Open(AppRoute.Subject(it.key)), R.drawable.ic_stacks) }
    val chapterItems =
        subjects
            .flatMap { subject ->
                subject.chapters.mapNotNull { chapter ->
                    val chapterId = chapter.chapterId?.toString() ?: return@mapNotNull null
                    val route = if (language) AppRoute.LanguageUnit(chapterId) else AppRoute.Chapter(chapterId)
                    SearchItem(chapterId, chapter.title, SearchAction.Open(route), R.drawable.ic_menu_book, subject.shortName)
                        .takeIf { matchesSearch(query, chapter.title) }
                }
            }.take(MAX_PLAN_CHAPTERS)

    return SearchGroup("plan", stringResource(R.string.search_group_plan), subjectItems + chapterItems)
}

@Composable
private fun mocksGroup(
    query: String,
    mocks: List<ExamMockSummary>,
): SearchGroup {
    val locale = currentLocale()
    val items =
        mocks
            .mapNotNull { mock ->
                mock.blockId?.let {
                    SearchItem(
                        "mock-$it",
                        stringResource(R.string.search_mock_exam, formatNumber(mock.number.toDouble(), locale)),
                        SearchAction.Open(AppRoute.Mock(it.toString())),
                        R.drawable.ic_timer,
                    )
                }
            }.filter { matchesSearch(query, it.label) }
            .take(MAX_MOCKS)

    return SearchGroup("mocks", stringResource(R.string.search_group_mocks), items)
}

/**
 * Main's ranking: courses as the API ranks them, then chapters whose titles hold the query, then
 * (for a query long enough to mean something) those that matched on their description. A chapter
 * the plan's results already show isn't listed again; [shownInPlan] are their ids.
 */
@Composable
private fun catalogGroup(
    query: String,
    results: CatalogSearchResponse?,
    shownInPlan: Set<String>,
): SearchGroup {
    val longQuery = normalizeSearch(query).length >= MIN_DESCRIPTION_QUERY_LENGTH

    fun <T> ranked(
        items: List<T>,
        title: (T) -> String,
    ) = items.filter { matchesSearch(query, title(it)) } +
        if (longQuery) items.filterNot { matchesSearch(query, title(it)) } else emptyList()

    val courses =
        results?.courses.orEmpty().map {
            SearchItem(
                "course-${it.id}",
                it.title,
                SearchAction.Open(AppRoute.CatalogCourse(it.id.toString())),
                R.drawable.ic_library_books,
            )
        }
    val chapters =
        ranked(results?.chapters.orEmpty().filter { it.id.toString() !in shownInPlan }) { it.title }.map {
            SearchItem(
                "chapter-${it.id}",
                it.title,
                SearchAction.Open(AppRoute.CatalogChapter(it.id.toString(), it.courseId.toString())),
                R.drawable.ic_menu_book,
                it.courseTitle,
            )
        }

    return SearchGroup(
        "catalog",
        stringResource(R.string.search_group_catalog),
        (courses + chapters).sortedByDescending { matchesSearch(query, it.label) },
    )
}

/** Whoever has what's typed in their name, with what they do. */
@Composable
private fun peopleGroup(people: List<PersonSummary>): SearchGroup =
    SearchGroup(
        PEOPLE_GROUP,
        stringResource(R.string.brands_people),
        people.map {
            SearchItem(
                "person-${it.username}",
                it.name,
                SearchAction.Open(AppRoute.Person(it.username)),
                R.drawable.ic_person,
                it.now?.title,
            )
        },
    )

/** The brands with what's typed in their name, then the products. */
@Composable
private fun brandsGroup(results: CatalogSearchResponse?): SearchGroup {
    val brands =
        results?.brands.orEmpty().map {
            SearchItem("brand-${it.id}", it.name, SearchAction.Open(AppRoute.Brand(it.slug)), PlaceIcon.Brands.icon)
        }
    val products =
        results?.products.orEmpty().map {
            val page = AppRoute.Product(it.brandSlug, it.slug)
            SearchItem("product-${it.id}", it.name, SearchAction.Open(page), R.drawable.ic_package_2, it.brandName)
        }
    return SearchGroup(BRANDS_GROUP, stringResource(R.string.navigation_brands), brands + products)
}

@Composable
private fun fallbackGroup(
    question: String,
    learner: Boolean,
    canAskBuddy: Boolean,
    buddy: String?,
): SearchGroup {
    val ask =
        buddy?.takeIf { canAskBuddy }?.let {
            SearchItem(
                "fallback-ask",
                stringResource(R.string.search_ask_question, it, question),
                SearchAction.Open(AppRoute.Buddy(ask = question)),
                R.drawable.ic_chat_bubble,
                stringResource(R.string.search_ask_detail),
            )
        }
    val start =
        SearchItem(
            "fallback-start",
            stringResource(if (learner) R.string.search_start_new_goal_named else R.string.search_start_goal_named, question),
            SearchAction.Open(AppRoute.StartGoal(goal = question)),
            R.drawable.ic_add,
        )

    return SearchGroup(
        FALLBACK_GROUP,
        stringResource(if (ask != null) R.string.search_group_ask else R.string.search_start_goal),
        listOfNotNull(ask, start),
    )
}

private const val PEOPLE_GROUP = "people"
private const val BRANDS_GROUP = "brands"
private const val FALLBACK_GROUP = "fallback"
private val PLACE_GROUPS = setOf("pages", "goals", "explanations")
private val ASKED_GROUPS = setOf(PEOPLE_GROUP, BRANDS_GROUP, "catalog", FALLBACK_GROUP)
private val COMBINING_ACCENTS = Regex("[\\u0300-\\u036f]")
private val SPACES = Regex("\\s+")
private const val MAX_PLAN_SUBJECTS = 4
private const val MAX_PLAN_CHAPTERS = 6
private const val MAX_MOCKS = 6
private const val MIN_DESCRIPTION_QUERY_LENGTH = 5
