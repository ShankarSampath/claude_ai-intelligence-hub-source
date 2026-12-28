# Data sources

The hub reads feeds, official APIs and open datasets. It does not scrape web pages. Each entry stores a short summary, the link and the date, not the full article.

"Tested live" means the source answered a real request on 28 December 2026 during development. The others are covered by parser tests with sample data. The status page of the running site shows the current state of each one.

| Source | Access | Tier | Schedule | Tested live |
|---|---|---|---|---|
| OpenAI News | RSS or Atom | official | every 3 hours | yes |
| Google DeepMind Blog | RSS or Atom | official | every 3 hours | yes |
| Google Blog: AI | RSS or Atom | official | every 3 hours | yes |
| Hugging Face Blog | RSS or Atom | official | every 3 hours | yes |
| Microsoft Research | RSS or Atom | official | daily | yes |
| Microsoft Agent Framework Blog | RSS or Atom | official | daily | yes |
| NVIDIA Technical Blog | RSS or Atom | official | daily | yes |
| AWS Machine Learning Blog | RSS or Atom | official | daily | yes |
| Model Context Protocol Blog | RSS or Atom | official | daily | yes |
| METR | RSS or Atom | official | daily | yes |
| Latent Space | RSS or Atom | press | daily | not yet |
| MarkTechPost | RSS or Atom | press | daily | yes |
| TLDR AI | RSS or Atom | press | daily | yes |
| Ben's Bites | RSS or Atom | press | daily | yes |
| Simon Willison | RSS or Atom | community | daily | yes |
| Claude Platform release notes | Published Markdown | official | every 3 hours | yes |
| arXiv API | Official API | data | daily | yes |
| Hugging Face Daily Papers | Public API | data | daily | yes |
| Hacker News (Algolia API) | Algolia public API | data | daily | yes |
| LiteLLM model registry | Open JSON, MIT licence | data | every 3 hours | yes |
| SWE-bench leaderboard data | Published JSON | data | daily | yes |
| PyPI and npm | Official JSON APIs | data | every 3 hours | yes |
| GitHub REST API | Official REST API | data | daily | not yet |

## Tiers

| Tier | Label in the app | Meaning |
|---|---|---|
| official | Confirmed | The organisation, authors or project published it |
| registry | Detected | Found in a public registry, perhaps before an announcement |
| press | Reported | A newsletter or news site wrote it |
| community | Community | Discussion or opinion |

## Reviewed notes

Files in `content` were written from vendor announcements, changelogs, documentation, READMEs, model cards and paper abstracts read on 28 December 2026. Each benchmark result keeps its publisher, URL, date, version and test conditions. Some release dates come from a third-party index, and the link shows which.

## Not included

| Source | Reason |
|---|---|
| Papers with Code | The service and its API are no longer available |
| The Batch | No official feed found |
| LMArena | No public API found. Results are not copied |
| Artificial Analysis | The API needs a key. Possible later as an option |
| OpenReview | Not built yet |
