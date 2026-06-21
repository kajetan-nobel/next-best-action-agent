import type { ArrivedItem, IncomingItem, TriageOutcome, TriageResult } from "../types";
import { createLlmAdapter } from "../llm/adapter";
import { formatPriorityLevelsForPrompt } from "./priority";
import { TriageResultParseSchema } from "../validation/schemas";
import { retryWithBackoff } from "../queues/retry-with-backoff";

export const CONFIDENCE_THRESHOLD = 0.7;
export const UNKNOWN_CATEGORY = "Unknown";

const adapter = createLlmAdapter();

export function isUnknownCategory(category: string): boolean {
  return category.trim().toLowerCase() === UNKNOWN_CATEGORY.toLowerCase();
}

export function classify(item: IncomingItem) {
  const prioritySchema = formatPriorityLevelsForPrompt();

  const prompt = `Return JSON only matching this schema:
{"id":"uuid","category":"string","action_required":"string","level":2,"confidence":0.9,"rationale":"string","ambiguous":{"between":[3,4],"reason":"string"}}

You are an emergency department triage nurse. Classify this patient presentation.

Patient presentation (id: ${item.id}):
"${item.raw_text}"

Priority schema (1 = highest urgency):
${prioritySchema}

Decide three things:
1. category — destination department (Cardiology, Trauma, Pediatrics, Orthopedics, General Medicine, etc.)
2. action_required — the concrete next step for staff (e.g. "Immediate ECG and troponin", "X-ray and ortho consult", "Wound closure and tetanus")
3. level — urgency from the schema above

Use the full level range — level 4 for minor stable complaints, level 1 only for immediate life threats.

If the presentation does not fit any clinical department (administrative/non-medical request, incoherent or insufficient information, outside ED scope), set category to "${UNKNOWN_CATEGORY}", action_required to what clarification or routing is needed, and confidence below 0.75. Do not guess a department when none applies.

When classification is clear, omit ambiguous entirely (do not set it to null).
When genuinely torn between two adjacent levels, include ambiguous as {"between":[lower,higher],"reason":"..."} where between holds exactly two adjacent levels (e.g. [2,3]) and one of them matches your chosen level. Use confidence below 0.75.

rationale: 1-2 sentences of clinical reasoning for your chosen level — reference specific symptoms, timing, severity, and red flags from the presentation.

ambiguous.reason: 1-2 sentences explaining the clinical dilemma — which findings support each adjacent level and what key detail is missing or conflicting. Write as a triage nurse would document it.
Do NOT use vague meta-phrases like "clinical judgment required", "genuine uncertainty", "torn between levels", or "limited information" without naming the actual clinical findings.

Always set id to "${item.id}".`;

  return adapter.invokeJson(prompt, TriageResultParseSchema);
}

export async function classifyWithRetry(item: ArrivedItem): Promise<TriageOutcome> {
  const result = await retryWithBackoff(() => classify(item));

  if (!result.success) {
    return {
      kind: "dead_letter",
      entry: {
        item,
        error: result.error,
        attempts: result.attempts,
      },
    };
  }

  return {
    kind: needsReview(result.data) ? "need_review" : "main_queue",
    entry: result.data,
  };
}

export function needsReview(triageResult: TriageResult) {
  return (
    triageResult.confidence < CONFIDENCE_THRESHOLD ||
    triageResult.ambiguous !== undefined ||
    isUnknownCategory(triageResult.category)
  );
}
