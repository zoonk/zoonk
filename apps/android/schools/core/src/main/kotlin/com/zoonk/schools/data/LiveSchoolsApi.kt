package com.zoonk.schools.data

import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.ListMeetingsTogetherOutputInner
import com.zoonk.schools.api.models.ListQuestionsOutputInner
import com.zoonk.schools.api.models.ListTodayInput
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.api.models.SayHowItWentInput
import com.zoonk.schools.api.models.WhoAmIOutput

class LiveSchoolSessionApi(
    private val api: SchoolsClients,
) : SchoolSessionApi {
    override suspend fun whoAmI(session: AuthenticatedSession): WhoAmIOutput = api.ask(session) { tasks.whoAmI(NOTHING_SENT) }.data

    override suspend fun leave(session: AuthenticatedSession) {
        when (session.kind) {
            SessionKind.Account -> {
                api.ask(session) { account.deleteCurrentSession() }
            }

            SessionKind.School -> {
                api.ask(session) { tasks.leaveDevice(NOTHING_SENT) }
            }

            // Nobody signed in with one.
            SessionKind.MessageLink -> {}
        }
    }
}

class LiveTodayApi(
    private val api: SchoolsClients,
) : TodayApi {
    /** With tomorrow, so an app left open overnight has the new day before there's a signal. */
    override suspend fun teacher(session: AuthenticatedSession): ListTodayOutput =
        api.ask(session) { teaching.listToday(ListTodayInput(bringsTomorrow = true)) }.data

    override suspend fun student(session: AuthenticatedSession): OpenMyDayOutput = api.ask(session) { tasks.openMyDay(NOTHING_SENT) }.data

    override suspend fun children(session: AuthenticatedSession): List<ListChildrenOutputInner> =
        api.ask(session) { people.listChildren(NOTHING_SENT) }.data

    override suspend fun questions(session: AuthenticatedSession): List<ListQuestionsOutputInner> =
        api.ask(session) { messages.listQuestions(NOTHING_SENT) }.data

    override suspend fun sayHowItWent(
        session: AuthenticatedSession,
        input: SayHowItWentInput,
    ) {
        api.ask(session) { teaching.sayHowItWent(input) }
    }

    override suspend fun meetingsTogether(session: AuthenticatedSession): List<ListMeetingsTogetherOutputInner> =
        api.ask(session) { messages.listMeetingsTogether(NOTHING_SENT) }.data
}
