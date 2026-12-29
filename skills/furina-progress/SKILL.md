---
name: furina-progress
description: Maintain the Furina Progress local project dashboard when requested. Report verified milestones, task statuses, tests, and blockers for a configured project. No native update_plan tool, MCP server, or online service required.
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

Report at meaningful checkpoints: task start, phase completion, test result, blocker, or handoff. The main development session owns its project report; avoid concurrent writers. A native plan tool is entirely optional, not required. Do not interrupt work merely to update the dashboard. Do not include credentials, private user data or raw logs; if the reporter is unavailable, continue the original task and report the limitation accurately.
