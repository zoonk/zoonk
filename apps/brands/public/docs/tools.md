# Everything a tool can do

The same things from your AI, the [command line](/docs/command-line) (`npx zoonk`) and the [API](/docs/api), after `/v1/companies/{company}`.

## Read

| | Tool | Command | API |
| --- | --- | --- | --- |
| Your company's page, plan and links | `get_company` | `brand show` | `GET` |
| The words on your page, by language | `get_page` | `brand page` | `GET /page` |
| Your products | `list_products` | `brand products` | `GET /products` |
| What customers struggle with, most common first | `list_problems` | `brand problems` | `GET /problems` |
| One problem, and what people wrote about it | `get_problem` | `brand problem` | `GET /problems/{problemId}` |
| Your courses, and how many people started each | `list_courses` | `brand courses` | `GET /courses` |
| One course's chapters and lessons | `get_course` | `brand course` | `GET /courses/{courseId}` |
| One lesson's screens | `get_lesson` | `brand lesson` | `GET /lessons/{lessonId}` |
| What your lessons are written from | `list_documents` | `brand documents` | `GET /documents` |
| Your job openings | `list_openings` | `brand openings` | `GET /openings` |
| People who agreed you see them | `list_people` | `brand people` | `GET /people` |
| One person, and how far they are | `get_person` | `brand person` | `GET /people/{personId}` |
| How many people learn, week by week | `get_numbers` | `brand numbers` | `GET /numbers` |
| This month's bill so far | `get_bill` | `brand bill` | `GET /bill` |
| What can change, and how | `describe_changes` | `brand changes options` | `GET /change-options` |
| What changes would do, storing nothing | `check_changes` | `brand changes check` | `POST /change-checks` |
| Changes waiting, or everything that happened | `list_changes` | `brand changes` | `GET /changes` |
| Whether suggested changes were approved | `get_changes` | `brand changes status` | `GET /changes/{batchId}` |

## Suggest

Nothing here changes your page. An admin [approves it first](/docs/approving).

| | Tool | Command | API |
| --- | --- | --- | --- |
| Suggest changes for an admin to approve | `propose_changes` | `brand changes propose` | `POST /changes` |
| Suggest putting back what changes replaced | `undo_changes` | `brand changes undo` | `POST /changes/{batchId}/undo` |
| Take back suggestions nobody approved yet | `withdraw_changes` | `brand changes withdraw` | `POST /changes/{batchId}/withdraw` |

What can change: your page's words, products, courses, chapters, lessons and their screens, practice questions, documents, job openings, and your company's name, color and languages. `describe_changes` says how.
