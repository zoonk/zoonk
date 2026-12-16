package com.zoonk.android.feature.tutor

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.conversation.CallStart
import com.zoonk.android.feature.conversation.callStarter
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Where a narrow goal's lesson settles part of the learner's question, its tutor offers "Why am I studying this?" as the
 * learner's own question: sent without a suggestion id, so the answer is written for their goal and never shared.
 */
@RunWith(AndroidJUnit4::class)
class TutorWhySuggestionTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val api = FakeTutorApi().apply { thread = TutorThread(emptyList(), hasMore = false, nextCursor = null) }

    @Test
    fun aNarrowGoalsLessonOffersWhyAndAsksItAsTheLearnersOwnQuestion() {
        show(asksWhy = true)

        compose.waitUntil(10_000) { compose.onAllNodesWithText(WHY).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText(WHY).performClick()
        compose.waitUntil(10_000) { api.asked.isNotEmpty() }

        assertEquals(listOf(WHY to null), api.asked.map { it.question to it.suggestion })
    }

    @Test
    fun anyOtherLessonOffersOnlyItsOwnSuggestions() {
        show(asksWhy = false)

        compose.waitUntil(10_000) { compose.onAllNodesWithText(SIMPLER.label).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText(WHY).assertDoesNotExist()
    }

    @Test
    fun aPortugueseLessonKeepsTheAskButtonInTheAppLanguage() {
        compose.setContent {
            ZoonkTheme {
                CompositionLocalProvider(LocalTutorResources provides lessonTutorResources("pt")) {
                    TutorAskButton(TutorScope.Step("lesson", "step", stepNumber = 2), TutorIdentity("Zu", BuddyLook())) {}
                }
            }
        }

        compose.onNodeWithContentDescription("Ask Zu about this screen").assertExists()
    }

    private fun show(asksWhy: Boolean) {
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main))
        val store =
            TutorStore(
                api,
                cache,
                session,
                { MutationResult.Done(Unit) },
                { _, _ -> MutationResult.Done(Unit) },
                { _, _ -> MutationResult.Done(Unit) },
                { true },
            ) { _, _, _ -> MutationResult.Obsolete }
        val vm =
            TutorViewModel(TutorScope.Step("lesson", "step", stepNumber = 2), store, SavedStateHandle()) { _, _ -> MutationResult.Obsolete }
        val routes = TutorRoutes(createAccount = {}, signIn = {}, subscribe = {}, open = {}, startCall = callStarter { CallStart.Failed })

        compose.setContent {
            ZoonkTheme {
                CompositionLocalProvider(LocalTutorResources provides lessonTutorResources("pt")) {
                    TutorPanel(
                        vm,
                        TutorAccess.Ask,
                        TutorIdentity("Zu", BuddyLook()),
                        routes,
                        lessonSuggestions = listOf(SIMPLER),
                        asksWhy = asksWhy,
                    )
                }
            }
        }
    }

    private companion object {
        const val WHY = "Por que estou estudando isso?"
        val SIMPLER = TutorSuggestion("Explique de um jeito mais simples", "simpler")
    }
}
