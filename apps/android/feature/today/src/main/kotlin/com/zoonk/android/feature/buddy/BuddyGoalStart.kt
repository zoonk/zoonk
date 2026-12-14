package com.zoonk.android.feature.buddy

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.onboarding.start.GoalErrorAlert
import com.zoonk.android.feature.onboarding.start.GoalSenderViewModel
import com.zoonk.android.feature.onboarding.start.SentGoalOpens
import com.zoonk.android.feature.tutor.TutorGreeting
import com.zoonk.android.feature.tutor.TutorSuggestion
import com.zoonk.android.feature.tutor.TutorSuggestions
import com.zoonk.android.feature.tutor.composerLines
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.android.ui.components.GoalBox
import com.zoonk.android.ui.components.lineHeight
import com.zoonk.android.ui.components.rememberGoalExamples
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.api.models.BuddyStatus

/**
 * Main's buddy without a goal to tutor: it offers to plan one. An example fills the box, and a goal from search ([ask])
 * waits there the same way; only the learner's own send reads the words, and goal setup opens on the draft it saved,
 * already reading them.
 */
@Composable
internal fun BuddyGoalStart(
    status: BuddyStatus,
    ask: String?,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val sender = viewModel { GoalSenderViewModel(app.onboarding, app.analytics) }
    val goal = androidx.compose.runtime.key(ask) { rememberTextFieldState(ask.orEmpty()) }
    SentGoalOpens(sender, goal, navigator)
    val focus = remember { FocusRequester() }
    val language = currentLocale().language
    val look = status.look()
    val name = buddyName(look.kind, status.buddy.name)
    val examples = rememberGoalExamples().take(EXAMPLES).map { TutorSuggestion(it.label) }

    BeforeFold { beforeFold ->
        BoxWithConstraints(Modifier.fillMaxSize().then(beforeFold), contentAlignment = Alignment.TopCenter) {
            val lines = composerLines(maxHeight, lineHeight(MaterialTheme.typography.bodyLarge))
            Column(
                Modifier
                    .widthIn(max = BUDDY_COLUMN_WIDTH)
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .heightIn(min = maxHeight)
                    .padding(start = pageMargin(), end = pageMargin(), top = 8.dp, bottom = 16.dp),
                verticalArrangement = Arrangement.SpaceBetween,
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
                    BuddyHeader(look, talked = false) { BuddyName(name) }
                    TutorGreeting(stringResource(R.string.buddy_page_goal_greeting, name))
                    val examplesLabel = stringResource(R.string.goal_box_examples)
                    TutorSuggestions(
                        suggestions = examples,
                        enabled = !sender.isSending,
                        onSend = {
                            goal.setTextAndPlaceCursorAtEnd(it.label)
                            focus.requestFocus()
                        },
                        modifier = Modifier.semantics { contentDescription = examplesLabel },
                    )
                }
                GoalBox(
                    state = goal,
                    modifier = Modifier.padding(top = 12.dp),
                    focusRequester = focus,
                    maxLines = lines,
                    onSubmit = { sender.send(it, language) },
                    onPasteMaterial = { sender.pasteToStart(it, goal.text.toString()) },
                    isSubmitting = sender.isSending,
                    placeholder = stringResource(R.string.buddy_page_goal_placeholder),
                    hiddenLabel = stringResource(R.string.buddy_page_goal_label),
                )
                GoalErrorAlert(
                    sender.error,
                    onCreateAccount = { navigator.open(AppRoute.Login) },
                    onOpenPlan = { navigator.open(AppRoute.Plan()) },
                    onSubscribe = { navigator.open(AppRoute.Subscription) },
                )
            }
        }
    }
}

private const val EXAMPLES = 3
