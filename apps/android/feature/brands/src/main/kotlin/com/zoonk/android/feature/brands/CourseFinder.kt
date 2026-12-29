package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.start.GoalErrorAlert
import com.zoonk.android.feature.onboarding.start.MaterialField
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.FilterChips
import com.zoonk.android.ui.components.FilterTab
import com.zoonk.android.ui.components.FinderField
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.api.models.BrandCourse
import com.zoonk.api.models.BrandProfile

/** A brand's courses as someone narrows them: by a topic, or by what they type, which is also what they can ask. */
@Stable
internal class CourseFinder(
    private val brand: BrandProfile,
    val model: CompanyBoxViewModel,
    val topics: List<CourseTopic>,
    index: CourseIndex,
    private val picked: () -> String?,
    private val onPick: (String?) -> Unit,
) {
    private val typed by derivedStateOf {
        model.box.words.text
            .trim()
            .toString()
    }

    val isAsking by derivedStateOf { typed.isNotEmpty() || model.box.composer.hasSendable }

    /** Null for every course. */
    val topic: CourseTopic? get() = topics.find { it.key == picked() }

    val isSearching get() = typed.isNotEmpty()

    private val found by derivedStateOf { index.find(typed) }

    val courses: List<ListedCourse> by derivedStateOf {
        val open = topic
        when {
            isSearching -> found.map(::withTopic)
            open == CourseTopic.Start -> brand.allCourses.inTopic(open).numbered()
            open != null -> brand.allCourses.inTopic(open).map { ListedCourse(it) }
            else -> brand.allCourses.map(::withTopic)
        }
    }

    private fun withTopic(course: BrandCourse) = ListedCourse(course, group = brand.topics.find { it.id == course.topicId }?.name)

    /** Shows one topic, or every course for a null [key], instead of what was typed. */
    fun pick(key: String?) {
        model.box.words.edit { replace(0, length, "") }
        onPick(key)
    }
}

internal val CourseTopic.key: String
    get() =
        when (this) {
            CourseTopic.Start -> "start"
            is CourseTopic.Named -> id.toString()
        }

/** [opensOn] is the last part of a topic's address, from the link that opened the page. */
@Composable
internal fun rememberCourseFinder(
    brand: BrandProfile,
    app: AppContainer,
    opensOn: String?,
): CourseFinder {
    val model = rememberBrandBox(brand, app)
    val locale = currentLocale()
    val topics = remember(brand) { courseTopics(brand.allCourses, brand.topics) }
    var picked by rememberSaveable(opensOn) { mutableStateOf(opensOn?.let { topics.at(it) }?.key) }
    return remember(brand, model) {
        CourseFinder(brand, model, topics, CourseIndex(brand.allCourses, brand.topics, locale), { picked }) { picked = it }
    }
}

/**
 * One field for finding and asking, and one row of topics. On a phone the field waits behind its icon, since the page's tabs
 * come first, and what someone types takes the topics' place.
 */
@Composable
internal fun CourseFinderBar(
    finder: CourseFinder,
    width: Dp,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val allowance by app.subscriptions.allowance.collectShown()
    val isWide = width >= FIELD_BESIDE_TOPICS
    val hasTopics = finder.topics.isNotEmpty()
    var isOpen by rememberSaveable { mutableStateOf(false) }
    val isFolded = hasTopics && !isWide && !isOpen && !finder.isAsking
    val focus = remember { FocusRequester() }
    var takesFocus by remember { mutableStateOf(false) }

    VisitOf(finder.model.visit)
    ActOn(finder.model.sent, navigator::open)

    val field: @Composable (Modifier) -> Unit = { modifier ->
        MaterialField(
            finder.model.box,
            app.onboarding.sources,
            navigator::open,
            modifier,
            guest = session.isVisiting,
            allowance = allowance.value,
            error = { GoalErrorAlert(finder.model.error, navigator::open) },
        ) { parts ->
            FinderField(
                state = finder.model.box.words,
                onSubmit = { parts.submit() },
                placeholder = stringResource(R.string.brands_finder),
                submitLabel = stringResource(R.string.goal_box_submit),
                canSubmit = finder.isAsking,
                isSubmitting = finder.model.box.isBusy,
                buttonBeside = isWide,
                focusRequester = focus,
                leading = parts.attach,
                attachments = parts.chips,
                onPasteMaterial = parts.paste,
                onReceiveFiles = parts.receive,
            )
        }
    }

    if (isWide) {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            field(Modifier.width(FIELD_WIDTH))
            if (hasTopics) Topics(finder, Modifier.weight(1f).bleed(LIST_ITEM_INSET))
        }
        return
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (!isFolded) {
            field(Modifier)
            LaunchedEffect(takesFocus) {
                if (takesFocus) focus.requestFocus()
                takesFocus = false
            }
        }
        if (hasTopics && !finder.isAsking) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                if (isFolded) {
                    OutlinedIconButton(
                        onClick = {
                            isOpen = true
                            takesFocus = true
                        },
                    ) { Icon(painterResource(R.drawable.ic_search), contentDescription = stringResource(R.string.brands_finder)) }
                }
                Topics(finder, Modifier.weight(1f).bleed(LIST_ITEM_INSET))
            }
        }
    }
}

/** Its chips start a list row's inset inside the row, which [modifier] takes back. */
@Composable
private fun Topics(
    finder: CourseFinder,
    modifier: Modifier,
) {
    val open = finder.topic.takeUnless { finder.isSearching }
    val all = FilterTab(null, stringResource(R.string.brands_topic_all), count = 0, selected = open == null && !finder.isSearching)
    val start = stringResource(R.string.brands_topic_start)
    val tabs =
        finder.topics.map { topic ->
            FilterTab(topic.key, if (topic is CourseTopic.Named) topic.name else start, count = 0, selected = topic == open)
        }
    FilterChips(listOf(all) + tabs, stringResource(R.string.brands_topics), finder::pick, modifier)
}

private val FIELD_BESIDE_TOPICS = 840.dp
private val FIELD_WIDTH = 368.dp
