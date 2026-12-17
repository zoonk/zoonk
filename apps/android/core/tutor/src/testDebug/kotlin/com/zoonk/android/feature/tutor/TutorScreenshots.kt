package com.zoonk.android.feature.tutor

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.memory.MemoryChangeShown
import com.zoonk.android.feature.memory.MemoryUndo
import com.zoonk.android.feature.memory.MemoryUpdated
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.UsageLimit
import com.zoonk.android.feature.plan.effect
import com.zoonk.android.feature.plan.planChange
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PlanChange
import com.zoonk.api.models.TutorToolOffer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.flow
import kotlinx.serialization.json.Json
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID

/**
 * Review screenshots of every tool offer and a memory update under the buddy's answers, written only
 * on demand: `-Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class TutorScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h5400dp-xhdpi")
    fun offers() = capture("tutor-offers", dark = false)

    @Test
    @Config(qualifiers = "w411dp-h5400dp-night-xhdpi")
    fun offersDark() = capture("tutor-offers-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h8000dp-xhdpi")
    fun offersAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("tutor-offers-font200", dark = false)
    }

    @Test
    @Config(qualifiers = "w411dp-h3800dp-xhdpi")
    fun planChanges() = capture("tutor-plan-changes", dark = false, turns = planChangeTurns())

    @Test
    @Config(qualifiers = "w390dp-h844dp-xhdpi")
    fun datedMocks() =
        captureDatedMocks(
            "tutor-dated-mocks",
            "Take practice out and give me full mocks on Thursday and Friday.",
            """{"kind":"setPractice","amount":"off","until":null}""",
        )

    @Test
    @Config(qualifiers = "w390dp-h844dp-night-xhdpi")
    fun datedMocksWithReview() =
        captureDatedMocks(
            "tutor-dated-mocks-review",
            "Stop practice, pause review until Friday and give me full mocks on Thursday and Friday.",
            """{"kind":"setPractice","amount":"off","until":null},{"kind":"setReview","off":true,"until":"2026-12-18"}""",
        )

    @Test
    @Config(qualifiers = "w390dp-h844dp-xhdpi")
    fun movedMock() =
        captureDatedMocks(
            "tutor-moved-mock",
            "Move my Friday mock to Saturday.",
            """{"kind":"removeMockTurns","froms":["2026-12-18"]}""",
            mocks = """{"kind":"addMockTurns","turns":[{"day":null,"from":"2026-12-19"}]}""",
        )

    private fun captureDatedMocks(
        name: String,
        question: String,
        changes: String,
        mocks: String = """{"kind":"addMockTurns","turns":[{"day":1,"from":"2026-12-17"},{"day":2,"from":"2026-12-18"}]}""",
    ) {
        val change = planChange(operations = "[$changes,$mocks]", status = "proposed")
        val reply =
            turn(
                "mocks",
                TutorTurn.Status.Completed,
                "Here’s the change.",
                question = question,
                toolOffer = offer("""{"kind":"chooseFocus","goalId":"$ID"}"""),
            ).copy(planChange = change)
        val vm = viewModel(listOf(reply))
        compose.setContent {
            ZoonkTheme { Surface { TutorPanel(vm, TutorAccess.Ask, TutorIdentity("Zu", BuddyLook()), ROUTES) } }
        }
        write(name)
        compose.onNodeWithText(appString(R.string.plan_apply)).tapForRender()
        compose.onNodeWithText(appString(R.string.tutor_plan_change_undo)).assertExists()
        write("$name-applied")
    }

    @Test
    @Config(qualifiers = "w411dp-h3800dp-night-xhdpi")
    fun planChangesDark() = capture("tutor-plan-changes-dark", dark = true, turns = planChangeTurns())

    /** The new-goal card at rest, while it sends the words, when they couldn't be read, and locked; then the lock's gate once pressed. */
    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun newGoalCards() = captureNewGoalCards("tutor-new-goal", dark = false)

    @Test
    @Config(qualifiers = "w411dp-h1600dp-night-xxhdpi")
    fun newGoalCardsDark() = captureNewGoalCards("tutor-new-goal-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h3200dp-xxhdpi")
    fun newGoalCardsAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureNewGoalCards("tutor-new-goal-font200", dark = false)
    }

    private fun captureNewGoalCards(
        name: String,
        dark: Boolean,
    ) {
        val open = offer(OFFERS.first())
        val locked = offer(OFFERS.first().replace(""""access":"open"""", """"access":"plusRequired""""))
        val readLimit = GoalError.ReadLimit(UsageLimit("day", "smallAi", "free"))
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        TutorOffer(open, ROUTES, null, {})
                        TutorOffer(open, ROUTES, OfferSave.Saving, {})
                        TutorOffer(open, ROUTES, null, {}, goalError = readLimit)
                        TutorOffer(locked, ROUTES, null, {})
                    }
                }
            }
        }
        write(name)
        compose.onAllNodesWithText(appString(R.string.gate_build_plan)).onLast().tapForRender()
        write("$name-gate")
    }

    /** The cards that save one setting with a tap: at rest, while saving, once saved, and when the save failed. */
    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun settingCards() = captureSettingCards("tutor-setting-cards", dark = false)

    @Test
    @Config(qualifiers = "w411dp-h1600dp-night-xxhdpi")
    fun settingCardsDark() = captureSettingCards("tutor-setting-cards-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h3200dp-xxhdpi")
    fun settingCardsAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureSettingCards("tutor-setting-cards-font200", dark = false)
    }

    private fun captureSettingCards(
        name: String,
        dark: Boolean,
    ) {
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        SETTING_OFFERS.forEachIndexed { index, json ->
                            TutorOffer(
                                offer(json),
                                ROUTES,
                                listOf(null, OfferSave.Saving, OfferSave.Saved, OfferSave.Failed)[index % 4],
                                {},
                            )
                        }
                        TutorOffer(offer(SETTING_OFFERS.last()), ROUTES, OfferSave.Saved, {})
                    }
                }
            }
        }
        write(name)
    }

    /** "Memory updated" under an answer, through each step of its Undo. */
    @Test
    @Config(qualifiers = "w411dp-h1200dp-xxhdpi")
    fun memoryLines() = captureMemoryLines("tutor-memory-lines", dark = false)

    @Test
    @Config(qualifiers = "w411dp-h1200dp-night-xxhdpi")
    fun memoryLinesDark() = captureMemoryLines("tutor-memory-lines-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h2400dp-xxhdpi")
    fun memoryLinesAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureMemoryLines("tutor-memory-lines-font200", dark = false)
    }

    private fun captureMemoryLines(
        name: String,
        dark: Boolean,
    ) {
        val added = listOf(memoryChange("Works in the morning", null))
        val several = listOf(memoryChange("Studies at night", "Studies after lunch"), memoryChange("Likes space", null))
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
                        MemoryUpdated(added, MemoryUndo.Offered, {})
                        MemoryUpdated(several, MemoryUndo.Offered, {})
                        MemoryUpdated(added, MemoryUndo.Undoing, {})
                        MemoryUpdated(several, MemoryUndo.Failed, {})
                        MemoryUpdated(added, MemoryUndo.Changed, {})
                        MemoryUpdated(added, MemoryUndo.Undone, {})
                    }
                }
            }
        }
        write(name)
    }

    private fun memoryChange(
        statement: String,
        previous: String?,
    ) = MemoryChangeShown(UUID.randomUUID(), statement, previous?.let { UUID.randomUUID() }, previous)

    /** A free learner's messages used up over the last 30 days: the notice in place of the composer, with the day more come back. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun messagesUsed() = captureMessagesUsed("phone")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun messagesUsedTablet() = captureMessagesUsed("tablet")

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun messagesUsedAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureMessagesUsed("phone-font200")
    }

    /** A question asked too soon after the last: the short break's wait over the composer, which keeps the question. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun slowedDown() = captureSlowedDown("phone", dark = false)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun slowedDownDark() = captureSlowedDown("phone-dark", dark = true)

    /** The composer at rest, then focused with a question typed, as main draws it on the same page. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun composer() = captureComposer("phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun composerDark() = captureComposer("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun composerMoreContrast() = captureComposer("phone-contrast", moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun composerDarkMoreContrast() = captureComposer("phone-dark-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun composerAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureComposer("phone-font200")
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun composerTablet() = captureComposer("tablet")

    /** A lesson step's empty conversation: the lesson's suggestions, and why it's studied where the goal asks one narrow question. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun lessonSuggestions() = captureLessonSuggestions("phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun lessonSuggestionsDark() = captureLessonSuggestions("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun lessonSuggestionsAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureLessonSuggestions("phone-font200")
    }

    private fun captureLessonSuggestions(
        size: String,
        dark: Boolean = false,
    ) {
        val vm = viewModel(emptyList(), scope = TutorScope.Step("lesson", "step", stepNumber = 2))
        val suggestions =
            listOf(
                TutorSuggestion("Explain it more simply", "simpler"),
                TutorSuggestion("Explain in more detail", "deeper"),
                TutorSuggestion("Give me another example", "example"),
            )
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    TutorPanel(
                        vm,
                        TutorAccess.Ask,
                        TutorIdentity("Zu", BuddyLook()),
                        ROUTES,
                        lessonSuggestions = suggestions,
                        asksWhy = true,
                    )
                }
            }
        }
        write("tutor-lesson-suggestions-$size")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun callPanels() = captureCalls("phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun callPanelsDark() = captureCalls("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun callPanelsAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureCalls("phone-large-font")
    }

    /** The panel a call's result opens before its first question, with the one-tap questions for what each result shows. */
    private fun captureCalls(
        size: String,
        dark: Boolean = false,
    ) {
        val calls =
            listOf(
                "practice" to TutorScope.Call.Kind.Practice(TutorScope.Call.Feedback(missedGoal = true, fix = true, word = "cuenta")),
                "practice-word" to
                    TutorScope.Call.Kind.Practice(
                        TutorScope.Call.Feedback(missedGoal = false, fix = false, word = "cuenta"),
                    ),
                "practice-no-feedback" to TutorScope.Call.Kind.Practice(feedback = null),
                "speaking-mock" to TutorScope.Call.Kind.SpeakingMock(graded = true),
                "exam-task-no-estimate" to TutorScope.Call.Kind.ExamTask(graded = false),
            )
        val scopes = calls.map { (_, kind) -> TutorScope.Call("call", "goal", kind) }
        val models = scopes.map { viewModel(emptyList(), scope = it) }
        val identity = TutorIdentity("Zu", BuddyLook())
        var shown by mutableIntStateOf(0)
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    key(shown) {
                        // The sheet as the learner opens it: its header over the panel.
                        Column(Modifier.padding(top = 12.dp)) {
                            TutorSheetHeader(scopes[shown], identity, onClose = {})
                            TutorPanel(models[shown], TutorAccess.Ask, identity, ROUTES, Modifier.weight(1f))
                        }
                    }
                }
            }
        }
        calls.forEachIndexed { index, (name, _) ->
            shown = index
            write("tutor-call-$name-$size")
        }
    }

    private fun captureComposer(
        size: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
    ) {
        val vm = viewModel(listOf(turn("t0", TutorTurn.Status.Completed, "Black holes bend light around them.", "What do black holes do?")))
        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface { TutorPanel(vm, TutorAccess.Ask, TutorIdentity("Zu", BuddyLook()), ROUTES) }
            }
        }
        write("tutor-composer-$size")
        compose.onNode(hasSetTextAction()).tapForRender()
        compose.onNode(hasSetTextAction()).performTextInput("Why can't light escape?")
        write("tutor-composer-$size-focused")
    }

    private fun write(name: String) {
        compose.waitForIdle()
        // Past the press ripple, so the send button shows at rest.
        compose.mainClock.advanceTimeBy(1_000)
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, compose.onRoot().captureRender().asAndroidBitmap())
    }

    private fun captureMessagesUsed(size: String) {
        val opens = Instant.now().plus(9, ChronoUnit.DAYS)
        val limit = """{"availableAt":"$opens","limit":30,"period":"rolling30Days","resource":"tutorMessage","tier":"free"}"""
        capture(
            "tutor-messages-used-$size",
            dark = false,
            turns = listOf(turn("t0", TutorTurn.Status.Completed, "Black holes bend light around them.", "What do black holes do?")),
            refusal =
                ApiException(
                    ApiError.Unavailable,
                    "USAGE_LIMIT_REACHED",
                    status = 402,
                    details = Json.parseToJsonElement("""{"limit":$limit}"""),
                ),
        )
    }

    private fun captureSlowedDown(
        size: String,
        dark: Boolean,
    ) = capture(
        "tutor-slowed-down-$size",
        dark = dark,
        turns = listOf(turn("t0", TutorTurn.Status.Completed, "Black holes bend light around them.", "What do black holes do?")),
        refusal =
            ApiException(
                ApiError.Unavailable,
                "SLOW_DOWN",
                status = 429,
                details = Json.parseToJsonElement("""{"retryAfterSeconds":90}"""),
            ),
    )

    private fun planChangeTurns() =
        listOf(
            planChange(
                operations = """[{"kind":"focusAreas","areas":["Administrative law","Mathematics"]}]""",
                status = "proposed",
                effect = effect(added = 2, topics = listOf("Mathematics")),
            ),
            planChange(
                operations = """[{"kind":"setPractice","amount":"more","until":null}]""",
                status = "proposed",
                effect = effect(added = 4, topics = listOf("Sets", "Tuples")),
            ),
            planChange(
                operations = """[{"kind":"skipAreas","areas":["Loops"]}]""",
                status = "proposed",
                effect = effect(removed = 3, topics = listOf("Loops")),
            ),
            planChange(operations = """[{"kind":"setPractice","amount":"more","until":null}]"""),
            planChange(operations = """[{"kind":"removeMockTurns","froms":["2026-12-18","2026-12-19"]}]""", status = "proposed"),
            planChange(operations = """[{"kind":"setDifficultyBias","bias":"harder"}]""", status = "declined"),
            planChange(operations = """[{"kind":"setDifficultyBias","bias":"easier"}]""", status = "replaced"),
            planChange(
                operations = """[{"kind":"setTargetDate","targetDate":"2026-11-30"}]""",
                status = "proposed",
                extra = """"officialDate":{"date":"2026-11-08","source":null}""",
            ),
        ).mapIndexed { index, change ->
            // Each change its own, as the server's are, so only the newest proposal, the official date's, is the one still asked.
            turn("c$index", TutorTurn.Status.Completed, "Here.").copy(planChange = change.copy(id = java.util.UUID(0, index + 1L)))
        }

    private fun capture(
        name: String,
        dark: Boolean,
        turns: List<TutorTurn> =
            OFFERS.mapIndexed {
                index,
                json,
                ->
                turn("offer$index", TutorTurn.Status.Completed, "Here.", toolOffer = offer(json))
            },
        refusal: ApiException? = null,
    ) {
        val vm = viewModel(turns, refusal)
        compose.setContent {
            ZoonkTheme(darkTheme = dark) { Surface { TutorPanel(vm, TutorAccess.Ask, TutorIdentity("Zu", BuddyLook()), ROUTES) } }
        }
        compose.onNode(hasSetTextAction()).performTextInput("I like space")
        compose.onNodeWithContentDescription(appString(R.string.tutor_send)).tapForRender()
        write(name)
    }

    private fun viewModel(
        turns: List<TutorTurn>,
        refusal: ApiException? = null,
        scope: TutorScope = TutorScope.Plan(ID, "conversation"),
    ): TutorViewModel {
        val api = FakeTutorApi()
        api.thread = TutorThread(turns, hasMore = false, nextCursor = null)
        api.refusal = refusal
        api.answers = {
            flow {
                emit(TutorAnswerEvent.Text("Noted: you like space."))
                emit(TutorAnswerEvent.Finish)
                emit(
                    TutorAnswerEvent.Remembered(listOf(remembered("Likes space", "Likes the ocean"), remembered("Studies at night", null))),
                )
            }
        }
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main))
        return TutorViewModel(
            scope,
            TutorStore(api, cache, session, {
                MutationResult.Done(Unit)
            }, { _, _ ->
                MutationResult.Done(
                    Unit,
                )
            }, { _, _ -> MutationResult.Done(Unit) }, { true }) { _, change, decision ->
                MutationResult.Done(change.copy(status = PlanChange.Status.valueOf(decision.name)))
            },
            SavedStateHandle(),
        ) { _, _ -> MutationResult.Obsolete }
    }

    private fun offer(json: String) = ApiJson.decodeFromString<TutorToolOffer>(json)

    private fun remembered(
        statement: String,
        previous: String?,
    ) = TutorMemoryChange(
        action = if (previous == null) TutorMemoryChange.Action.Added else TutorMemoryChange.Action.Replaced,
        fact = TutorMemoryChange.Fact(UUID.randomUUID(), statement),
        previous = previous?.let { TutorMemoryChange.Fact(UUID.randomUUID(), it) },
    )

    private companion object {
        val ROUTES =
            TutorRoutes(
                createAccount = {},
                signIn = {},
                subscribe = {},
                open = {},
            )

        const val ID = "6a1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f"

        val SETTING_OFFERS =
            listOf(
                """{"kind":"variety","goalId":"$ID","languageFlag":"mx","targetLanguage":"es","targetRegion":"MX","taughtRegion":"ES"}""",
                """{"kind":"variety","goalId":"$ID","languageFlag":null,"targetLanguage":"pt","targetRegion":"BR","taughtRegion":"PT"}""",
                """{"kind":"contentCountry","country":"BR","countryName":"Brazil","goalId":"$ID","languageFlag":"br"}""",
                """{"kind":"homeCountry","country":"ES","countryName":"Spain","goalId":"$ID","languageFlag":"es-ct"}""",
                """{"kind":"contentCountry","country":"PT","countryName":"Portugal","goalId":"$ID","languageFlag":"pt"}""",
                """{"kind":"homeCountry","country":"MX","countryName":"Mexico","goalId":"$ID","languageFlag":"mx"}""",
            )

        val OFFERS =
            listOf(
                """{"kind":"startGoal","access":"open","goal":"quero passar no concurso do IBAMA com folga, me ajuda a montar um """ +
                    """plano de estudos","topic":"Concurso do IBAMA","course":null}""",
                """{"kind":"startGoal","access":"open","goal":"Learn Spanish for a trip to Mexico","topic":"Spanish for travel",""" +
                    """"course":{"id":"$ID","brandSlug":"zoonk","slug":"spanish","title":"Spanish basics",""" +
                    """"description":"Greetings, numbers and ordering food, for your first trip.","imageUrl":null}}""",
                """{"kind":"startGoal","access":"plusRequired","goal":"Pass the ENEM","topic":"ENEM","course":null}""",
                """{"kind":"startGoal","access":"open","goal":"Pass the ENEM","course":null}""",
                """{"kind":"chapterTest","chapterId":"$ID","chapterTitle":"Cell biology","goalId":"$ID","lessonsLeft":6}""",
                """{"kind":"chooseFocus","goalId":"$ID"}""",
                """{"kind":"conversationCall","chapterId":"$ID","goalId":"$ID","unitTitle":"At the café",""" +
                    """"call":{"character":{"name":"Lucía","role":"a barista"},"defaultMinutes":3,"limit":null,""" +
                    """"minutes":[3],"paused":false,"plusMinutes":[5,10]}}""",
                """{"kind":"mockExam","access":"open","goalId":"$ID","subjects":["Math"]}""",
                """{"kind":"mockExam","access":"plusRequired","goalId":"$ID","subjects":[]}""",
                """{"kind":"essay","cadence":"weekly","goalId":"$ID","lessonsBetween":15,"subject":"Essay","subjectKey":"essay"}""",
                """{"kind":"essay","cadence":"finalWeeks","goalId":"$ID","lessonsBetween":null,"subject":"Essay","subjectKey":"essay"}""",
                """{"kind":"mistakes","goalId":"$ID","open":4}""",
                """{"kind":"pronunciation","count":3,"goalId":"$ID","words":["perro","ferrocarril","arroz"]}""",
                """{"kind":"stats"}""",
                """{"kind":"logbook"}""",
                """{"kind":"memory"}""",
                """{"kind":"plus","subscribed":false}""",
            )
    }
}
