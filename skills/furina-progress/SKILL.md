---
name: furina-progress
description: Maintain the Furina Progress local project dashboard when requested. Report verified milestones, task statuses, tests, and blockers for a configured project. No native update_plan tool or online service required.
---

# Furina Progress

Find the installed dashboard directory from FURINA_PROGRESS_HOME or the path specified by the user/installer. Read its projects.json for the configured project ID; do not guess or modify another project. See the repository README for setup.

Use the following commands from any working directory, replacing <dashboard-directory> and <project-id> with actual local values:
```powershell
node "<dashboard-directory>\report.mjs" --project "<project-id>" --read
node "<dashboard-directory>\report.mjs" --project "<project-id>" --revision 0 --file "<report.json>"
```
Replace revision 0 with the last read revision. A revision conflict means read the latest data, merge intentionally, and retry. The report is a JSON snapshot, not a log:
```json
{"milestone":"Current phase","summary":"Actual progress","tasks":[{"id":"m1","title":"Verify baseline","status":"done","evidence":"Name and result of the actual verification"},{"id":"m2","title":"Implement next step","status":"running","evidence":""}],"tests":[{"name":"Regression","status":"pending","evidence":""}],"blockers":[]}
```
Task states: pending, running, done, blocked. Test states: pass, fail, pending, blocked. Done/pass require concrete actual evidence. Keep stable task IDs and retain incomplete tasks; explain plan changes. Don't infer progress from token usage, elapsed time or number of tool calls.

Passive local observation is the default; do not make additional model calls just to refresh progress. The background dashboard reads structured log events, native plan updates, command exits, file changes, tool replies and numeric test summaries. Preserve an existing confirmed plan and never infer its completion from activity counts. Use the manual report CLI only when a new or changed task plan is needed and no authoritative native plan is available, at key verified acceptance/handoff, when recording a material blocker or safe pause, or when explicitly requested. Do not write repetitive JSON on each task or test event. The main development session owns its project report; avoid concurrent writers. A native plan tool is entirely optional, not required. Do not interrupt work merely to update the dashboard. Do not include credentials, private user data or raw logs; if the reporter is unavailable, continue the original task and report the limitation accurately.

## Default development workflow

For multi-stage development, use three stages: complete the planned features first, consolidate bug fixes second, and run comprehensive testing and acceptance third.
1. Implement the features in dependency and user-priority order. Record non-blocking defects for follow-up instead of repeatedly running full regressions after every small change.
2. Address recorded defects, interaction, compatibility and integration issues after the features are in place.
3. Run applicable unit, integration, regression, real user-path, performance and packaging tests. If defects are found, fix them and re-test; never claim untested work passed.

Keep necessary compilation, targeted smoke checks and safety checks during implementation. Fix blockers, data-integrity risks, major regressions and user-specified urgent defects immediately. Quota protection, pause requests and dependencies remain binding. Follow explicit task-specific user direction (including bug-only or test-only tasks) instead of expanding the scope. Report real phase transitions and preserve unfinished tasks.

## Independent development, repair and testing progress

Keep the overall task list intact. At an already necessary reporting checkpoint, report `currentPhase` and independent `stageTasks` lists with the actual planned feature deliverables, defect fixes and verification cases. Any phase list may be omitted to preserve prior evidence; provide an empty array only if the phase is explicitly empty. Each list uses stable IDs, title, status (pending/running/done/blocked/unknown) and evidence; done requires concrete evidence. For a task belonging wholly to one phase, attach the optional `phase` key (development/repair/test) instead of duplicating it. Never set development to done merely because a test command ran, never require final acceptance to mark an already implemented feature finished, and never mark tests passed merely because code exists. Do not make an extra reporting/model call solely to populate the stage dashboard. On the next natural checkpoint, use records already in scope. The dashboard labels legacy partial groups and historical tests independently; an absent denominator is displayed as unknown, not 0% or 100%.

```json
{"currentPhase":"repair","stageTasks":{"development":[{"id":"feature-a","title":"Implement interface","status":"done","evidence":"Implementation commit and source review"}],"repair":[{"id":"bug-a","title":"Fix incorrect focus","status":"running","evidence":""}],"test":[{"id":"qa-a","title":"End-to-end regression","status":"pending","evidence":""}]}}
```

## Shared quota protection
At task start, each meaningful checkpoint and before expensive work, run the quota check (control.mjs --check includes the quota check; do not repeat both at the same checkpoint):
    node "<dashboard-directory>\quota.mjs" --check
Exit code 0: continue. Exit code 2: a fresh shared quota window is at or below the locally configured threshold (default 2%); save changes and evidence, update the existing report, and end this turn at a safe boundary. Do not kill processes, touch other sessions or start new batches. Exit code 3: unknown or stale; never assume a reset; if the last snapshot was low, prioritize saving progress and ask the user to verify. Poll only at checkpoints. This is cooperative, not a hard real-time stop. Local quota-settings.json (optional) accepts stopPercent and maxAgeMinutes.
## Open in Codex
Use the Furina Progress plugin global or current-thread panel when supported. If the host has not discovered the plugin yet, open http://127.0.0.1:47841/ in the desktop Codex built-in Browser and split view. Ensure the local service is running; do not restart active development sessions. No cloud tunnel, no credentials, and no upload of original logs. The panel provides a redacted progress view; detailed evidence stays on the usual local dashboard.

## 1.4 User controls
At task start, each task boundary, and before expensive work run:
    node "<dashboard-directory>\control.mjs" --project <project-id> --check
Treat its priorities as the user's current ordering preferences, preserving dependencies and any unsafe-to-interrupt work. Urgent/high precede normal/low when ready. For gate=pause, stop starting new work, save a report with evidence and resumption steps. If control.mode=pause, acknowledge the exact current request with:
    node "<dashboard-directory>\control.mjs" --project <project-id> --ack <requestId>
Then end the turn safely. Never force-kill or label an unacknowledged request as stopped. A changed request ID must be re-read. If gate=unknown, never assume a quota reset. The same report CLI now includes control metadata.
The user's explicit Continue click may start the official local codex exec resume CLI for the configured original conversation only when the native log confirms it ended, there is unfinished work, the quota snapshot is fresh and above threshold, the original workspace and CLI are configured, and no prior resume is in flight. Otherwise the dashboard saves permission or refuses unsafe launch and directs the user to the original conversation. Existing sessions must load this updated Skill for cooperative stopping and task prioritization.

## Automatic enrollment (2.1)
When configured through the user's global Codex instructions or approved lifecycle hooks, the local auto-context.mjs helper matches only an exact registered root conversation ID. Run node auto-context.mjs --current from the installed dashboard directory to resolve your current local CODEX_THREAD_ID. If matched, use this skill without requiring a copied prompt. An unregistered/ambiguous or missing ID never writes reports; do not guess from the cwd. The optional SessionStart/UserPromptSubmit command hook reads only the event session ID and adds brief context; user must review/trust hooks normally. Never bypass trust or auto-launch unrelated sessions.
