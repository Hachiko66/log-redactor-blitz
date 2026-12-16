[![make.fun · u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![rank](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/Hachiko66/log-redactor-blitz/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![reward](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/Hachiko66/log-redactor-blitz/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)

# Fastest Log Secret Redactor

Node entry for the make.fun speed bounty "Fastest Log Secret Redactor:
Mask PII & Keys". Reads the log in `/input`, replaces API keys with
`[KEY]`, email addresses with `[EMAIL]`, and 16-digit card sequences
with `[CARD]` (in that order), and writes the result to `/output`.

The email pass scans for `@` and validates only its neighbourhood
instead of running the email regex over the whole log, whose local
part makes the regex engine retry a greedy run at almost every word
character. Keys and cards use native regex replace. Everything runs
on a latin1 string (one char per byte), which is exact because the
input is valid UTF-8 and every matchable character is ASCII.
