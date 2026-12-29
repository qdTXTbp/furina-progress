# Furina Progress

A local dashboard for monitoring structured project progress across multiple Codex sessions. It combines **explicit agent reports** with an optional read-only view of local Codex task events; it does not guess completion percentages from token usage or elapsed time.

## Features
- Per-project milestones, checklist, verified completion count, current tasks, tests, blockers and last update.
- Optional native task state and plan event fallback. No native `update_plan`, MCP server, account, API key, model call, or network service required.
- Authoritative session header matching, including continuation filenames with multiple IDs; bounded incremental JSONL reading.
- Local-only HTTP server on `127.0.0.1:47841`, no external network requests.
- Revision-aware atomic progress reports, a user-invoked Codex skill and packaged plugin manifest.

## Windows quick start
1. Install Node.js 24 or a recent compatible Node runtime. Download or clone this repository.
2. Copy `projects.example.json` to `projects.json`. Replace the entries with your own project names/IDs and optional native Codex thread UUIDs. Leave the thread empty to use report-only mode. Never commit your real projects.json or reports.
3. Double-click `Start-Furina-Progress.cmd`, or run `node server.mjs`. Open http://127.0.0.1:47841/.
4. Copy the `skills/furina-progress` folder to your Codex skills directory (typically `~/.codex/skills`). Tell each development session where this repository is installed, or set `FURINA_PROGRESS_HOME` in that session. Use `$furina-progress`, or read the skill's instructions directly when an existing session has not discovered newly installed skills.
5. Read and submit project reports using `node report.mjs --project example --read` and `node report.mjs --project example --revision 0 --file report.json`. Use the revision returned by the read. The board updates automatically.

Use `Stop-Furina-Progress.cmd` to stop only the dashboard. The development sessions keep running. The progress percentage is completed items divided by the current explicit plan size, not a prediction of release readiness.

## Tests
Run `node --test test.mjs` (synthetic data only). The source includes `.codex-plugin/plugin.json` and the standalone skill. Native CLI plugin registration is optional: copying the skill and launching the app is sufficient.

## Privacy
`projects.json`, `reports/`, session logs, credentials and local state must stay local. Only explicitly configured project logs are read, only structured events are retained in memory, and no raw logs are served. Initial reads are bounded to the last 256 MiB.
