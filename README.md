# AI Intelligence Hub

A daily AI research, models, agents and evaluation tracker for people moving into AI agent and AI evaluation engineering. It collects updates from official feeds and open data, scores them for your focus areas, and turns them into a 60-minute learning routine.

**How it stays honest**

- Every update has a source link and a date. Entries without a date are dropped, not guessed.
- Only items from the last 24 hours count as today. Older items are labelled.
- Each section shows when it was last collected, and says so when a source fails. Old data is kept.
- One chart shows one benchmark version from one publication. A check in CI enforces this.
- Items without a written analysis say so. The text shown is the publisher's own summary.

## What is inside

| Section | What you get |
|---|---|
| Briefing | Six answers for today, then a filterable list: last 24 hours, 7 days, 60 days, weekly summary, archive |
| 60-minute routine | Material picked for the day, timers, checklist, streak and notes |
| Agents | 18 profiles, a comparison table and key ideas |
| Evaluation | 20 concepts, 15 tools with examples and exercises, a comparison table |
| Voice AI | Concepts, providers and a repeatable test protocol |
| Models | Prices, limits and capabilities, side-by-side comparison, published results by ability |
| Benchmarks | 23 benchmarks explained, dated results, SWE-bench history |
| Papers, GitHub radar, Companies | Collected updates with context |
| What to build | 12 projects with steps, references and success criteria |
| Sources and status | Health of every source |

Bookmarks, read state, notes and progress are stored in your browser only. Use **Saved, Export** to move them.

## Quick start

You need Node 22 or later and Python 3.12 or later.

```bash
npm ci
npm run dev                      # http://localhost:5173, using the data in public/data

python -m venv .venv && . .venv/bin/activate
pip install -e '.[dev,llm]'
aihub collect --tier daily       # refresh every source
aihub weekly                     # rebuild weekly summaries
aihub validate                   # check content and data
```

## Put it online with GitHub Pages

1. Push the repository to GitHub. On the free plan, Pages needs a **public** repository. Private repositories need GitHub Pro, Team or Enterprise.
2. Open **Settings, Pages** and set **Source** to **GitHub Actions**.
3. Open **Actions, Collect data, Run workflow** and choose `daily`. This collects live data and deploys the site.

After that it runs by itself. The site is static, so any other static host works too: publish the `dist` folder from `npm run build`.

> A Pages site is public even when it comes from a private repository, unless you use GitHub Enterprise Cloud. The site contains no personal data.

## Settings

Everything is optional. Add secrets under **Settings, Secrets and variables, Actions**.

| Name | Where | Purpose |
|---|---|---|
| `GITHUB_TOKEN` | Provided by Actions. Set it yourself only for local runs | Higher GitHub API limit |
| `ANTHROPIC_API_KEY` | Secret | Turns on written analysis for up to 12 relevant new items per day |
| `AIHUB_LLM_MODEL` | Variable | Model for the analysis. Default `claude-opus-5-6` |

For local analysis, `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart`. The pipeline only starts the analysis step when `ANTHROPIC_API_KEY` is set. Claude Opus 5.6 needs 30-day data retention, so choose another model if your organisation has zero data retention.

Never commit keys. `.env` is ignored by Git.

## Automation

| Job | When (UTC) | What it does |
|---|---|---|
| Collect data, frequent | 04:17, 07:17, 10:17, 13:17, 16:17, 19:17, 22:17 | Official release feeds, model registry, package versions |
| Collect data, daily | 01:47 (07:17 in India) | Every source, GitHub radar, papers, optional analysis |
| Collect data, weekly | Monday 02:37 | Completes last week's research summary |
| Deploy | After each data change or code push | Builds and publishes the site |
| CI | Pull requests and code pushes | Lint, tests, validation, build and browser tests |

GitHub can start scheduled jobs late when it is busy. In public repositories it also turns schedules off after 60 days without repository activity.

## Tests

```bash
ruff check pipeline && pytest    # pipeline
npm test                         # frontend logic
npm run build && npm run e2e     # browser tests, desktop and mobile
```

Set `CHROME_PATH` to use an installed Chrome instead of `npx playwright install chromium`.

## Keeping the reference notes current

Model notes, agent profiles, evaluation tools, benchmark results and projects live in [`content`](content) as JSON. They were reviewed on 28 December 2026 and are updated by hand. Edit a file, change its `checked` date and run `aihub validate`. Pages warn readers when notes are more than 60 days old.

## Known limits

- Meta, DeepSeek, Qwen, Mistral, xAI and Cohere have no official feed here. Their models come from the registry, newsletters and manual review.
- Papers with Code no longer has an API. The Batch has no official feed that we found. LMArena and Artificial Analysis are cited, not collected.
- Benchmark results other than SWE-bench are entered by hand. SWE-bench's own board has had no new entry since February 2026.
- Edited paper summaries are based on abstracts.
- Code examples for evaluation tools follow the official docs but have not been run.
- Relevance scores come from keyword rules in [`config/taxonomy.yaml`](config/taxonomy.yaml). They explain themselves but can be wrong.
- Star growth appears once there are two snapshots at least 20 hours apart.
- Progress does not sync between devices.

## Roadmap

1. Optional sources that need a free key, such as the Artificial Analysis API.
2. A weekly email or Slack digest.
3. OpenReview and conference calendars.
4. Sync progress through a private Gist.
5. An evaluation set for the written analysis, so its accuracy is measured over time.

## More

- [Architecture](docs/ARCHITECTURE.md)
- [Data sources](docs/DATA_SOURCES.md)
- [MIT licence](LICENSE). Linked articles, papers and trademarks belong to their owners.
