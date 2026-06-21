# Next-Best-Action Agent

An emergency department triage agent that ingests free-text patient presentations, classifies each against a fixed 4-level priority schema, and maintains a live priority queue so **"what's next?"** always reflects clinical severity and arrival order — including when a more urgent case must jump ahead of cases already waiting.

Synthetic presentations are generated for demoability (no real patient data). Uncertain or failed classifications are routed to explicit review/dead-letter lanes rather than silently dropped.

## Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [pnpm](https://pnpm.io/)
- [Ollama](https://ollama.com/) running locally with `llama3.2` (or set `OLLAMA_MODEL`)

No mock LLM mode — a live Ollama instance is required.

## Setup & usage

```bash
pnpm install
pnpm start                    # generate + triage (default 20 cases)
pnpm start --count 10         # override batch size
pnpm start --json             # machine-readable final queue state
pnpm start --debug            # log LLM prompts and raw responses
pnpm start --model llama3.2   # override Ollama model
```

`pnpm start` runs a one-shot batch demo:

1. **Phase 1 — live trace** — for each item: raw text, triage result (level, category, action, confidence, rationale), routing decision (`main_queue` / `need_review` / `dead_letter`), and current **"next up"** (peek of main queue).
2. **Phase 2 — final summary** — full queue state across all four priority buckets plus `needReview` and `deadLetter`.

---

## Priority schema

| Level | Name         | Urgency   |
|-------|--------------|-----------|
| 1     | Emergency    | Highest   |
| 2     | Urgent       |           |
| 3     | Standard     |           |
| 4     | Non-urgent   | Lowest    |

---

### LangGraph flow

```
START → stamp_arrival → safeguard_validate → enqueue → END
↓
classifyWithRetry (Zod + retry)
↓
main_queue | need_review | dead_letter
```

The graph is invoked **once per item**

---

## Key behaviors

### Synthetic generation

- LLM produces `raw_text` only; code assigns IDs.
- Generated in **chunks of 3** (`CHUNK_SIZE`) for JSON reliability with local Ollama — retries only lose a chunk; loop fills gaps when the model returns fewer items than requested.
- Zod preprocessor tolerates common response drift (bare arrays, alternate field names).

### Validation & safeguard

Two distinct concerns:

1. **Structural validation** — Zod parse of LLM output. Failure → retry safeguard.
2. **Confidence/ambiguity routing** — route to `need_review` when:
   - `confidence < 0.7`, OR
   - `ambiguous` is present, OR
   - `category` is `Unknown` (non-clinical / insufficient information)

Uncertain cases keep a best-guess `level` for display but are **never** enqueued in the main priority queue.

**Retry:** 4 attempts total (1 initial + 3 retries). Backoff: 500 ms → 1 s → 5 s with ±25% jitter. Exhausted retries → `dead_letter`; pipeline continues.

### Queue prioritization & re-ordering

- Four FIFO buckets by level (1–4). `peek()` / `pop()` scan lowest-numbered non-empty bucket first.
- **Queue jump:** higher-priority arrivals surface ahead of lower-priority items structurally via bucket precedence — no explicit re-sort or special-case logic.
- **Tie-breaking within a level:** FIFO by enqueue order. Because items are processed sequentially, this matches arrival order in practice.

### Routing summary

| Outcome | Condition | Queue effect |
|---------|-----------|--------------|
| `main_queue` | Valid, confident, unambiguous, known category | Enqueued in level bucket |
| `need_review` | Low confidence, ambiguous, or Unknown category | Separate review list |
| `dead_letter` | Failed after 4 attempts | Dead-letter list with error |

---

## Design notes

### Decisions and trade-offs

- **Local Ollama** — no API keys. Trade-off: weaker JSON adherence; complexity lives in validation/retry, not prompt engineering alone.
- **LangGraph for a linear pipeline** — three nodes today; extension point for future human-review or re-triage nodes.
- **Chunked generation** — reliability over speed for local models.
- **Separate review/dead-letter lanes** — nothing silently dropped or crashed on a bad classification.

### Evaluation — how you'd know triage is good

No automated eval in this repo. A credible approach:

- **Gold-label set** — expert-assigned level, category, and action on 50–200 cases. Measure exact and adjacent (±1) level accuracy.
- **Calibration** — confidence vs. correctness; `need_review` cases should error more often than main-queue cases.
- **Safeguard audit** — review `need_review` for false positives; verify dead-letter captures genuine failures.
- **Queue sanity** — unit tests with stubbed classification confirm bucket precedence and FIFO.
- **Regression harness** — pin prompts + model version; re-run gold set on every change.

### With more time

- Restore Vitest coverage for queue ordering and safeguard retry/routing (stubbed LLM, fake timers).
- Explicit `arrived_at` sort within buckets — today FIFO holds because items are processed sequentially (enqueue order ≈ arrival order); a concurrent or out-of-order intake would need sort-on-insert by timestamp.
- Gold-label eval harness; separate generation vs. classification temperature.
- More manual tests
- Re-triage from `need_review`.
- Cleanup `validation/schema`

### AI tooling & verification

Most of the codebase was written with **Cursor agents** (prompt drafting, module scaffolding, refactors). That speeds up boilerplate but does not prove the triage is clinically sound — so verification was kept explicit and layered:

- **Prompts** — generation and classification prompts were agent-drafted, then manually reviewed for schema alignment (field names, priority levels, routing rules). Agents suggested wording; a human checked that prompts match what Zod expects and what the queue actually does.
- **Structural checks (automated)** — every LLM response passes through Zod (`validation/schemas.ts`). Wrong types, missing fields, or malformed JSON trigger retry → dead letter. `pnpm build` catches type errors. This confirms the pipeline *parses* output reliably, not that the output is *medically correct*.
- **Behavioral checks (manual)** — inspect raw prompts/responses; repeated `pnpm start` runs to eyeball the colored trace (level distribution, `need_review` / dead-letter routing, queue-jump in “next up”). No gold-label dataset or model-graded eval.
- **What we did not do** — ask the LLM to score its own triage, or treat “no Zod error” as “good triage”.
