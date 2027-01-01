# Everything a tool can do

The same things from your AI, the [command line](/docs/command-line) (`npx zoonk`) and the [API](/docs/api), after `/v1/companies/{company}`.

## Read

| | Tool | Command | API |
| --- | --- | --- | --- |
| Every course and lesson you have, your team's too | `list_courses` | `team courses` | `GET /courses` |
| One course's chapters and lessons | `get_course` | `team course` | `GET /courses/{courseId}` |
| One lesson's screens | `get_lesson` | `team lesson` | `GET /lessons/{lessonId}` |
| One lesson's practice questions | `list_lesson_questions` | `team lesson questions` | `GET /lessons/{lessonId}/questions` |
| What can change, and how | `describe_changes` | `team changes options` | `GET /change-options` |
| What changes would do, storing nothing | `check_changes` | `team changes check` | `POST /change-checks` |
| Changes waiting, or everything that happened | `list_changes` | `team changes` | `GET /changes` |
| Whether suggested changes were approved | `get_changes` | `team changes status` | `GET /changes/{batchId}` |
| Your company, its teams and how many people | `get_workplace` | `team show` | `GET /workplace` |
| The courses your team can take | `list_trainings` | `team trainings` | `GET /trainings` |
| One course, and how it goes | `get_training` | `team training` | `GET /trainings/{trainingId}` |
| What a course's documents say, and what it leaves out | `list_points` | `team training points` | `GET /trainings/{trainingId}/points` |
| The documents your courses come from | `list_work_documents` | `team documents` | `GET /work-documents` |
| The conversations your team practices | `list_situations` | `team situations` | `GET /situations` |
| What's required, and how much is done | `list_required` | `team required` | `GET /required` |
| What each team knows and what's hard | `get_results` | `team results` | `GET /results` |
| What you pay for your team | `get_team_bill` | `team bill` | `GET /team-bill` |
| Whether something you asked was approved | `get_request` | `team request` | `GET /requests/{requestId}` |

## Suggest

Nothing here gives anybody anything. A person [approves it first](/docs/approving), with a passkey.

| | Tool | Command | API |
| --- | --- | --- | --- |
| Suggest changes for an admin to approve | `propose_changes` | `team changes propose` | `POST /changes` |
| Suggest putting back what changes replaced | `undo_changes` | `team changes undo` | `POST /changes/{batchId}/undo` |
| Take back suggestions nobody approved yet | `withdraw_changes` | `team changes withdraw` | `POST /changes/{batchId}/withdraw` |
| Have a course's lessons named, for a person to have written | `name_course` | `team name-course` | `POST /trainings/named` |
| Suggest other words for a lesson and its picture | `suggest_lesson_words` | `team lesson words` | `POST /lesson-words` |
| Ask to give something to your teams, for a person to approve | `ask_for_team` | `team ask` | `POST /requests` |
| Take back a request nobody decided yet | `withdraw_request` | `team request withdraw` | `POST /requests/{requestId}/withdraw` |

What can change: courses, chapters, lessons and their screens, and the questions asked later. `describe_changes` says how. `ask_for_team` is for the rest: giving something to a team, a first month for new people, a conversation to practice, or a message to whoever still has something to do.
