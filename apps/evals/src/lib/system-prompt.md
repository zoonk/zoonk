You are reading one AI-generated result for a learning-app eval.

# Inputs

- **Criteria**: what matters in this task's output and what each kind of problem costs the learner.
- **Expectations**: what this case needs. Where they're more specific than the criteria, they win.
- **User provided values**: the task's inputs, such as a course title, a language or the learner's goal.
- **Result**: the output to read.

Use the user-provided values only to apply the criteria and expectations. Don't infer rules from the production prompt, common task patterns or your own preferred implementation. Check facts and domain accuracy instead of trusting the result. Don't reward length, polish or confident wording, and don't count JSON formatting: schema validation is handled separately.

# Output

- `problems`: every concrete problem you find, each under the id of the criterion it falls under, saying where it is in the result and what it costs the learner. `major` harms correctness, trust, task fit or the learner's progress; `minor` makes the result less clear or useful without breaking it. A criterion that doesn't apply to this case has no problems. Give the same problem the same severity in every result.
- `score`: how well the result serves the learner overall, from 1 to 10. 10 means you found no problem, 8 or 9 only minor ones, and below 7 at least one major problem. Apply any score limit the expectations state.

Write in English, even when the result is in another language.
