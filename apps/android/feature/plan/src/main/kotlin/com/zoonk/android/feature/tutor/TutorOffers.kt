package com.zoonk.android.feature.tutor

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.TrackShown
import com.zoonk.android.feature.conversation.PracticeCallSheet
import com.zoonk.android.feature.conversation.rememberPracticeCallState
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.goalErrorMessage
import com.zoonk.android.feature.plan.varietyNote
import com.zoonk.android.feature.subscription.SubscribeGate
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.KindDot
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.flagEmoji
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.format.varietyName
import com.zoonk.android.ui.format.varietyNameInSentence
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.TutorToolOffer
import com.zoonk.api.models.TutorToolOfferChapterTest
import com.zoonk.api.models.TutorToolOfferConversationCall
import com.zoonk.api.models.TutorToolOfferCountry
import com.zoonk.api.models.TutorToolOfferEssay
import com.zoonk.api.models.TutorToolOfferMistakes
import com.zoonk.api.models.TutorToolOfferMockExam
import com.zoonk.api.models.TutorToolOfferPronunciation
import com.zoonk.api.models.TutorToolOfferStartGoal
import com.zoonk.api.models.TutorToolOfferStartGoalCourse
import com.zoonk.api.models.TutorToolOfferVariety

/** A place or practice the buddy offers under its answer; each opens only from the learner's tap. */
@Composable
internal fun TutorOffer(
    offer: TutorToolOffer,
    routes: TutorRoutes,
    save: OfferSave?,
    onApply: () -> Unit,
    modifier: Modifier = Modifier,
    goalError: GoalError? = null,
) {
    when (offer) {
        is TutorToolOffer.TutorToolOfferUnknownValue -> {
            return
        }

        is TutorToolOffer.TutorToolOfferStartGoalValue -> {
            StartGoalOffer(offer.value, routes, sending = save == OfferSave.Saving, goalError, onStart = onApply, modifier)
        }

        is TutorToolOffer.TutorToolOfferChapterTestValue -> {
            ChapterTestOffer(offer.value, routes, modifier)
        }

        is TutorToolOffer.TutorToolOfferChooseFocusValue -> {
            OfferCard(
                title = stringResource(R.string.tutor_offer_choose_focus),
                description = stringResource(R.string.tutor_offer_choose_focus_description),
                tile = { OfferIcon(R.drawable.ic_target) },
                modifier = modifier,
            ) {
                OfferButton(stringResource(R.string.tutor_offer_open)) {
                    routes.open(AppRoute.Plan(focus = "choose", focusGoalId = offer.value.goalId.toString()))
                }
            }
        }

        is TutorToolOffer.TutorToolOfferConversationCallValue -> {
            ConversationCallOffer(offer.value, routes, modifier)
        }

        is TutorToolOffer.TutorToolOfferMockExamValue -> {
            MockExamOffer(offer.value, routes, modifier)
        }

        is TutorToolOffer.TutorToolOfferEssayValue -> {
            EssayOffer(offer.value, routes, modifier)
        }

        is TutorToolOffer.TutorToolOfferMistakesValue -> {
            MistakesOffer(offer.value, routes, modifier)
        }

        is TutorToolOffer.TutorToolOfferPronunciationValue -> {
            PronunciationOffer(offer.value, routes, modifier)
        }

        is TutorToolOffer.TutorToolOfferVarietyValue -> {
            VarietyOffer(offer.value, save, onApply, modifier)
        }

        is TutorToolOffer.TutorToolOfferCountryValue -> {
            CountryOffer(offer.value, save, onApply, modifier)
        }

        is TutorToolOffer.TutorToolOfferStatsValue -> {
            PlaceOffer(
                R.string.tutor_offer_stats,
                R.string.tutor_offer_stats_description,
                R.drawable.ic_bar_chart,
                AppRoute.Statistics,
                routes,
                modifier,
            )
        }

        is TutorToolOffer.TutorToolOfferLogbookValue -> {
            PlaceOffer(
                R.string.tutor_offer_logbook,
                R.string.tutor_offer_logbook_description,
                R.drawable.ic_event_note,
                AppRoute.Logbook,
                routes,
                modifier,
            )
        }

        is TutorToolOffer.TutorToolOfferMemoryValue -> {
            PlaceOffer(
                R.string.tutor_offer_memory,
                R.string.tutor_offer_memory_description,
                R.drawable.ic_psychology,
                AppRoute.Memory,
                routes,
                modifier,
            )
        }

        is TutorToolOffer.TutorToolOfferPlusValue -> {
            val subscribed = offer.value.subscribed
            OfferCard(
                title = stringResource(R.string.tutor_offer_plus),
                description =
                    stringResource(if (subscribed) R.string.tutor_offer_plus_subscribed else R.string.tutor_offer_plus_description),
                tile = { OfferIcon(R.drawable.ic_auto_awesome) },
                modifier = modifier,
            ) {
                OfferButton(
                    stringResource(if (subscribed) R.string.tutor_offer_manage else R.string.subscription_subscribe),
                    onClick = routes.subscribe,
                )
            }
        }
    }
}

/**
 * Titled with the new goal's subject; its press reads the learner's words, so goal setup opens already reading them. An
 * older card with no subject quotes the words instead.
 */
@Composable
private fun StartGoalOffer(
    offer: TutorToolOfferStartGoal,
    routes: TutorRoutes,
    sending: Boolean,
    error: GoalError?,
    onStart: () -> Unit,
    modifier: Modifier,
) {
    val locked = offer.access == TutorToolOfferStartGoal.Access.PLUS_REQUIRED
    val topic = offer.topic?.takeIf { it.isNotBlank() }
    val card = remember { BringIntoViewRequester() }
    LaunchedEffect(error) { if (error != null) card.bringIntoView() }

    OfferCard(
        title = topic ?: stringResource(R.string.tutor_offer_start_goal),
        description =
            if (topic !=
                null
            ) {
                stringResource(R.string.gate_start_goal)
            } else {
                stringResource(R.string.tutor_offer_goal, offer.goal)
            },
        tile = { OfferIcon(R.drawable.ic_add) },
        modifier = modifier.bringIntoViewRequester(card),
    ) {
        OfferAction(
            stringResource(R.string.gate_build_plan),
            gate = if (locked) stringResource(R.string.tutor_offer_goal_gate) else null,
            routes,
            busy = sending,
            filled = true,
            onClick = onStart,
        )
        error?.let { OfferFailure(goalErrorMessage(it)) }
        offer.course?.let { CatalogCourseRow(it) { routes.open(AppRoute.CatalogCourse(it.id.toString())) } }
    }
}

@Composable
private fun CatalogCourseRow(
    course: TutorToolOfferStartGoalCourse,
    onOpen: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        HorizontalDivider()
        Text(
            stringResource(R.string.tutor_offer_catalog_course),
            Modifier.padding(top = 8.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
        )
        Row(
            Modifier
                .fillMaxWidth()
                .clip(MaterialTheme.shapes.medium)
                .clickable(onClick = onOpen)
                .padding(vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            CourseImage(course.imageUrl)
            Column(Modifier.weight(1f)) {
                Text(course.title, style = MaterialTheme.typography.titleSmall)
                course.description?.let {
                    Text(
                        it,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        overflow = TextOverflow.Ellipsis,
                        maxLines = 2,
                        style = MaterialTheme.zoonkType.compact,
                    )
                }
            }
            Box(Modifier.align(Alignment.CenterVertically)) {
                com.zoonk.android.ui.components
                    .ListRowChevron()
            }
        }
    }
}

/** Main's subject icon: the course's picture on white, or a book where it has none. */
@Composable
private fun CourseImage(imageUrl: String?) {
    val shape = Modifier.size(COURSE_IMAGE_SIZE).clip(MaterialTheme.shapes.medium)

    if (imageUrl != null) {
        AsyncImage(model = imageUrl, contentDescription = null, modifier = shape.background(Color.White), contentScale = ContentScale.Crop)
    } else {
        Box(shape.background(MaterialTheme.colorScheme.surfaceContainerHigh), contentAlignment = Alignment.Center) {
            Icon(painterResource(R.drawable.ic_library_books), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** The test screen starts it from its own button, as it does from Today. */
@Composable
private fun ChapterTestOffer(
    offer: TutorToolOfferChapterTest,
    routes: TutorRoutes,
    modifier: Modifier,
) {
    val lessons = offer.lessonsLeft.toInt()

    OfferCard(
        title = stringResource(R.string.tutor_offer_chapter_test, offer.chapterTitle),
        description = pluralStringResource(R.plurals.tutor_offer_chapter_test_lessons, lessons, lessons),
        tile = { OfferIcon(R.drawable.ic_fast_forward) },
        modifier = modifier,
    ) {
        OfferButton(stringResource(R.string.tutor_offer_take_test), icon = R.drawable.ic_play_arrow) {
            routes.open(AppRoute.TestOut(chapterId = offer.chapterId.toString()))
        }
    }
}

@Composable
private fun ConversationCallOffer(
    offer: TutorToolOfferConversationCall,
    routes: TutorRoutes,
    modifier: Modifier,
) {
    val call = offer.call
    val character = call.character
    val state = rememberPracticeCallState(call.defaultMinutes)

    OfferCard(
        title = offer.unitTitle,
        description =
            when {
                call.paused -> stringResource(R.string.tutor_offer_call_paused)
                character != null -> stringResource(R.string.tutor_offer_call_with, character.name, character.role)
                else -> stringResource(R.string.tutor_offer_call)
            },
        tile = { KindDot(LearnKind.Conversation) },
        modifier = modifier,
    ) {
        if (!call.paused) {
            OfferButton(stringResource(R.string.tutor_offer_practice)) { state.sheetOpen = true }
            PracticeCallSheet(call, offer.chapterId, offer.goalId, routes.startCall, routes.open, state)
        }
    }
}

@Composable
private fun MockExamOffer(
    offer: TutorToolOfferMockExam,
    routes: TutorRoutes,
    modifier: Modifier,
) {
    val locked = offer.access == TutorToolOfferMockExam.Access.PLUS_REQUIRED

    OfferCard(
        title = stringResource(R.string.tutor_offer_mock),
        description =
            stringResource(if (offer.subjects.isEmpty()) R.string.tutor_offer_mock_description else R.string.tutor_offer_mock_by_subject),
        tile = { KindDot(LearnKind.Mock) },
        modifier = modifier,
    ) {
        OfferAction(
            stringResource(R.string.tutor_offer_choose),
            gate = if (locked) stringResource(R.string.tutor_offer_mock_gate) else null,
            routes,
        ) {
            routes.open(AppRoute.MockChooser)
        }
    }
}

@Composable
private fun EssayOffer(
    offer: TutorToolOfferEssay,
    routes: TutorRoutes,
    modifier: Modifier,
) {
    val lessons = offer.lessonsBetween?.toInt()

    OfferCard(
        title = offer.subject,
        description =
            if (lessons == null) {
                stringResource(R.string.tutor_offer_essay_final_weeks)
            } else {
                pluralStringResource(R.plurals.tutor_offer_essay_lessons, lessons, lessons)
            },
        tile = { KindDot(LearnKind.Essay) },
        modifier = modifier,
    ) {
        OfferAction(
            stringResource(R.string.tutor_offer_open),
            gate = null,
            routes,
        ) {
            routes.open(AppRoute.Subject(offer.subjectKey))
        }
    }
}

@Composable
private fun MistakesOffer(
    offer: TutorToolOfferMistakes,
    routes: TutorRoutes,
    modifier: Modifier,
) {
    val count = offer.`open`.toInt()

    OfferCard(
        title = stringResource(R.string.tutor_offer_mistakes),
        description = pluralStringResource(R.plurals.tutor_offer_mistakes_open, count, count),
        tile = { KindDot(LearnKind.Mistakes) },
        modifier = modifier,
    ) { OfferButton(stringResource(R.string.tutor_offer_open)) { routes.open(AppRoute.Mistakes) } }
}

@Composable
private fun PronunciationOffer(
    offer: TutorToolOfferPronunciation,
    routes: TutorRoutes,
    modifier: Modifier,
) {
    val count = offer.count.toInt()

    OfferCard(
        title = pluralStringResource(R.plurals.tutor_offer_pronunciation, count, count),
        description = formatList(offer.words, currentLocale()),
        tile = { OfferIcon(R.drawable.ic_mic, tint = MaterialTheme.zoonk.warning) },
        modifier = modifier,
    ) { OfferButton(stringResource(R.string.tutor_offer_practice)) { routes.open(AppRoute.Pronunciation(offer.goalId.toString())) } }
}

/** Saves the learner's country with one tap, as the plan's changes apply, then says it took. */
@Composable
private fun VarietyOffer(
    offer: TutorToolOfferVariety,
    save: OfferSave?,
    onApply: () -> Unit,
    modifier: Modifier,
) {
    val locale = currentLocale()
    SettingOffer(
        title = varietyName(offer.targetLanguage, offer.targetRegion, locale),
        description =
            varietyNote(LocalResources.current, locale, offer.targetLanguage, offer.targetRegion, offer.taughtRegion)
                ?: stringResource(
                    R.string.tutor_offer_variety_description,
                    varietyNameInSentence(offer.targetLanguage, offer.targetRegion, locale),
                ),
        tile = { FlagTile(offer.languageFlag, R.drawable.ic_translate) },
        save = save,
        button = stringResource(R.string.tutor_plan_change_apply),
        saved = stringResource(R.string.tutor_offer_variety_applied),
        onApply = onApply,
        modifier = modifier,
    )
}

/** The goal's content country, which rebuilds the plan for it, or where the learner lives, which changes no plan. */
@Composable
private fun CountryOffer(
    offer: TutorToolOfferCountry,
    save: OfferSave?,
    onApply: () -> Unit,
    modifier: Modifier,
) {
    if (offer.kind == TutorToolOfferCountry.Kind.HOME_COUNTRY) {
        SettingOffer(
            title = stringResource(R.string.tutor_offer_home_country_title, offer.countryName),
            description = stringResource(R.string.tutor_offer_home_country_description),
            tile = { FlagTile(offer.languageFlag, R.drawable.ic_location_on) },
            save = save,
            button = stringResource(R.string.settings_save),
            saved = stringResource(R.string.tutor_offer_home_country_saved),
            onApply = onApply,
            modifier = modifier,
        )
    } else {
        SettingOffer(
            title = stringResource(R.string.tutor_offer_country_title, offer.countryName),
            description = stringResource(R.string.tutor_offer_country_new_plan),
            tile = { FlagTile(offer.languageFlag, R.drawable.ic_location_on) },
            save = save,
            button = stringResource(R.string.country_change_confirm),
            saved = stringResource(R.string.tutor_offer_country_applied),
            onApply = onApply,
            modifier = modifier,
        )
    }
}

/**
 * A setting saved with one tap, as the plan's changes apply: once saved, [saved] takes the description's place and the
 * button leaves; a failure brings the card back into view.
 */
@Composable
private fun SettingOffer(
    title: String,
    description: String,
    tile: @Composable () -> Unit,
    save: OfferSave?,
    button: String,
    saved: String,
    onApply: () -> Unit,
    modifier: Modifier,
) {
    val card = remember { BringIntoViewRequester() }
    LaunchedEffect(save) { if (save == OfferSave.Failed) card.bringIntoView() }
    val done = save == OfferSave.Saved

    OfferCard(
        title = title,
        description = description.takeUnless { done },
        tile = tile,
        modifier = modifier.bringIntoViewRequester(card),
        note = saved.takeIf { done },
    ) {
        if (!done) OfferButton(button, busy = save == OfferSave.Saving, onClick = onApply)
        if (save == OfferSave.Failed) OfferFailure(stringResource(R.string.tutor_plan_change_failed))
    }
}

/** Main's `FlagTile`: the country's flag, or [fallback] where it has none. */
@Composable
private fun FlagTile(
    flag: String?,
    @DrawableRes fallback: Int,
) {
    val emoji = flag?.let(::flagEmoji)

    if (emoji == null) {
        OfferIcon(fallback)
    } else {
        // At the body's small size, a flag is as wide as the tile at every text size.
        Text(emoji, Modifier.wrapContentSize(unbounded = true).clearAndSetSemantics {}, style = MaterialTheme.typography.bodySmall)
    }
}

/** Why a card's one-tap write didn't take, read out as it arrives. */
@Composable
private fun OfferFailure(message: String) {
    Text(
        message,
        Modifier.semantics { liveRegion = LiveRegionMode.Assertive },
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
private fun PlaceOffer(
    @StringRes title: Int,
    @StringRes description: Int,
    @DrawableRes icon: Int,
    route: AppRoute,
    routes: TutorRoutes,
    modifier: Modifier,
) {
    OfferCard(
        title = stringResource(title),
        description = stringResource(description),
        tile = { OfferIcon(icon) },
        modifier = modifier,
    ) { OfferButton(stringResource(R.string.tutor_offer_open)) { routes.open(route) } }
}

/** Main's `OfferCard`; [note] says how it went, in the description's place and type, once the card is used. */
@Composable
private fun OfferCard(
    title: String,
    description: String?,
    tile: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    note: String? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    OutlinedCard(modifier.widthIn(max = TUTOR_CARD_MAX_WIDTH).fillMaxWidth()) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                val titleLine =
                    with(LocalDensity.current) {
                        MaterialTheme.typography.titleSmall.lineHeight
                            .toDp()
                    }
                Box(Modifier.size(OFFER_ICON_SIZE * glyphScale(), titleLine), contentAlignment = Alignment.Center) { tile() }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleSmall)
                    description?.let {
                        ReadingText(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.compact)
                    }
                    note?.let {
                        Text(
                            it,
                            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.zoonkType.compact,
                        )
                    }
                }
            }
            content()
        }
    }
}

@Composable
private fun OfferIcon(
    @DrawableRes icon: Int,
    tint: Color = MaterialTheme.colorScheme.onSurfaceVariant,
) {
    Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(OFFER_ICON_SIZE * glyphScale()), tint = tint)
}

@Composable
internal fun OfferButton(
    label: String,
    modifier: Modifier = Modifier,
    busy: Boolean = false,
    @DrawableRes icon: Int? = null,
    filled: Boolean = false,
    enabled: Boolean = true,
    focusableWhenDisabled: Boolean = false,
    onClick: () -> Unit,
) {
    val leadingIcon: (@Composable () -> Unit)? = icon?.let { { ButtonIcon(it) } }

    if (LocalTutorActionFilled.current ?: filled) {
        Button(
            onClick = onClick,
            modifier = modifier,
            enabled = enabled,
            busy = busy,
            focusableWhenDisabled = focusableWhenDisabled,
            leadingIcon = leadingIcon,
            size = ButtonSize.Small,
        ) { Text(label, textAlign = TextAlign.Center) }
    } else {
        OutlinedButton(
            onClick = onClick,
            modifier = modifier,
            enabled = enabled,
            busy = busy,
            focusableWhenDisabled = focusableWhenDisabled,
            leadingIcon = leadingIcon,
            size = ButtonSize.Small,
        ) { Text(label, textAlign = TextAlign.Center) }
    }
}

/** The card's usual action; with a [gate], tapping it shows the gate in its place instead. */
@Composable
private fun OfferAction(
    label: String,
    gate: String?,
    routes: TutorRoutes,
    busy: Boolean = false,
    filled: Boolean = false,
    onClick: () -> Unit,
) {
    var gated by rememberSaveable { mutableStateOf(false) }

    if (gated && gate != null) {
        TrackShown(AnalyticsEvent.SubscriptionGateShown)
        SubscribeGate(gate, routes.subscribe)
    } else {
        OfferButton(label, busy = busy, filled = filled) { if (gate != null) gated = true else onClick() }
    }
}

internal val TUTOR_CARD_MAX_WIDTH = 520.dp
private val OFFER_ICON_SIZE = 16.dp
private val COURSE_IMAGE_SIZE = 44.dp
