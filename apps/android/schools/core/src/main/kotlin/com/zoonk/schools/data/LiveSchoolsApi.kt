package com.zoonk.schools.data

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.android.data.perform
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.ListMeetingsTogetherOutputInner
import com.zoonk.schools.api.models.ListQuestionsOutputInner
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.api.models.WhoAmIOutput

/** [accounts] is Zoonk's own API: a grown-up's name is their account's, which the schools' side doesn't answer. */
class LiveSchoolSessionApi(
    private val api: SchoolsClients,
    private val accounts: ApiClients,
) : SchoolSessionApi {
    override suspend fun whoAmI(session: AuthenticatedSession): WhoAmIOutput {
        val who = api.ask(session) { tasks.whoAmI(NOTHING_SENT) }.data
        if (who.name != null || session.kind != SessionKind.Account) return who
        val user = perform { accounts.clients(session).account.getCurrentUser() }.user
        return who.copy(name = user.name.ifBlank { user.email })
    }

    override suspend fun leave(session: AuthenticatedSession) {
        when (session.kind) {
            SessionKind.Account -> api.ask(session) { account.deleteCurrentSession() }
            SessionKind.School -> api.ask(session) { tasks.leaveDevice(NOTHING_SENT) }
        }
    }
}

class LiveTodayApi(
    private val api: SchoolsClients,
) : TodayApi {
    override suspend fun teacher(session: AuthenticatedSession): ListTodayOutput =
        api.ask(session) { teaching.listToday(NOTHING_SENT) }.data

    override suspend fun student(session: AuthenticatedSession): OpenMyDayOutput = api.ask(session) { tasks.openMyDay(NOTHING_SENT) }.data

    override suspend fun children(session: AuthenticatedSession): List<ListChildrenOutputInner> =
        api.ask(session) { people.listChildren(NOTHING_SENT) }.data

    override suspend fun questions(session: AuthenticatedSession): List<ListQuestionsOutputInner> =
        api.ask(session) { messages.listQuestions(NOTHING_SENT) }.data

    override suspend fun meetingsTogether(session: AuthenticatedSession): List<ListMeetingsTogetherOutputInner> =
        api.ask(session) { messages.listMeetingsTogether(NOTHING_SENT) }.data
}
