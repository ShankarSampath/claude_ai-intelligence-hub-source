# Architecture

The hub is a static site with a scheduled data pipeline. Git is the database: every collection is a commit, so there is a full history and nothing to host or pay for.

```mermaid
flowchart LR
  subgraph Sources
    F[RSS and Atom feeds]
    A[arXiv, Hugging Face, Hacker News APIs]
    R[LiteLLM registry, SWE-bench JSON]
    G[GitHub API, PyPI, npm]
  end
  subgraph Pipeline["GitHub Actions: python package aihub"]
    H[Fetch<br/>retry, pacing, ETags] --> P[Parse and normalise]
    P --> C[Topics, relevance, priority]
    C --> D[Deduplicate]
    D --> L[Optional Claude analysis<br/>number check]
    L --> V[Validate]
  end
  subgraph Repo["Git repository"]
    J[public/data JSON]
    S[data/state]
    K[content: reviewed notes]
  end
  F & A & R & G --> H
  V --> J & S
  K --> D
  J & K --> B[Vite build] --> W[GitHub Pages]
  W --> U[Browser<br/>progress in localStorage]
```

## Stack

| Part | Choice | Reason |
|---|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS | Static output, fast, no server |
| Charts | Hand-written HTML and SVG | Few chart types, small bundle, accessible |
| Pipeline | Python, requests, feedparser | Good feed parsing, easy to test |
| Storage | JSON in Git | Free, versioned, readable |
| Automation and hosting | GitHub Actions and Pages | Lives with the code |

## Pipeline

1. **Fetch.** Sources run in parallel, with spacing per host. Temporary errors are retried, `Retry-After` is honoured, and ETags avoid repeat downloads.
2. **Normalise.** Every source produces the same item shape. Undated entries are dropped.
3. **Classify.** Keyword rules in `config/taxonomy.yaml` give topics and a score from 0 to 10 for each role, with the reason. Rules can never assign "Critical breakthrough".
4. **Deduplicate.** By canonical URL first, then by similar titles within four days. Titles with different version numbers never match. The most authoritative source leads and the others are listed as "Also covered by".
5. **Analyse, optional.** Claude writes the explanation fields from the source text only. A note with a number that is not in the source is rejected. Any API failure leaves the item as it was.
6. **Validate and commit.** Bad data fails the job before anything is committed.

### When something fails

One failing source is recorded in `status.json` with its error and its last successful time. The other sources continue and older data stays. The job fails only when every source fails.

## Files

| Path | Content |
|---|---|
| `public/data/items.json` | Updates from the last 60 days |
| `public/data/archive/YYYY-MM.json` | Older updates |
| `public/data/weekly/` | Weekly summaries |
| `public/data/models.json`, `swebench.json`, `versions.json`, `repos.json` | Tables |
| `public/data/status.json` | Source health and collection times |
| `data/state/` | ETags, first-seen models, star snapshots. Not published |
| `content/` | Reviewed reference notes |
| `config/` | Sources and scoring rules |

## Frontend

Pages load on demand and use hash addresses, so the site works under any path. Filters are stored in the address. Data is checked again when you return to a tab after 30 minutes. If a download fails, the last loaded copy stays with a message.

Text from sources is rendered as text, never as HTML.

## Add a source

Add an entry to `feeds` in `config/sources.yaml` with an id, name, URL, tier, schedule and sections. Sources with another format need a parser in `pipeline/aihub/collectors` and a test.
