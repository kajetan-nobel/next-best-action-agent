import { z } from "zod";
import { createLlmAdapter } from "../llm/adapter";
import { formatPriorityLevelsForPrompt } from "../intake/priority";
import { retryWithBackoff } from "../queues/retry-with-backoff";

const adapter = createLlmAdapter();

const GenerationResponseSchema = z.preprocess((value) => {
  if (typeof value !== "object" || value === null) return value;

  const root = value as Record<string, unknown>;
  const source = Array.isArray(root.presentations)
    ? root.presentations
    : Array.isArray(value)
      ? value
      : null;

  if (!source) return value;

  const presentations = source.flatMap((item) => {
    if (typeof item === "string") {
      const raw_text = item.trim();
      return raw_text ? [{ raw_text }] : [];
    }

    if (typeof item !== "object" || item === null) return [];

    const record = item as Record<string, unknown>;
    for (const key of ["raw_text", "text", "presentation", "description"]) {
      const candidate = record[key];
      if (typeof candidate === "string") {
        const raw_text = candidate.trim();
        if (raw_text) return [{ raw_text }];
      }
    }

    return [];
  });

  return { presentations };
}, z.object({
  presentations: z
    .array(z.object({ raw_text: z.string().min(1) }))
    .min(1),
}));

export async function generateChunk(count: number) {
  const prioritySchema = formatPriorityLevelsForPrompt();

  const prompt = `Return JSON only with this exact shape:
{"presentations":[{"raw_text":"..."}]}

You are generating synthetic intake for an emergency department triage nurse.

Priority schema (1 = highest urgency):
${prioritySchema}

Generate exactly ${count} random, diverse, fictional patient presentations.
Each is a unique free-text description (1-3 sentences) as a triage nurse might hear or read at intake.

Cover the full severity range from the schema above — include some level 4 (minor) cases, some where urgency is genuinely hard to call, and 1-2 where the appropriate department is unclear (administrative, non-clinical, or nonsensical intake).
All cases must be clearly fictional. Every object must have a non-empty raw_text.`;

  const result = await retryWithBackoff(async () => {
    const response = await adapter.invokeJson(prompt, GenerationResponseSchema);
    const valid = response.presentations
      .map((p) => ({ raw_text: p.raw_text.trim() }))
      .filter((p) => p.raw_text.length > 0);

    if (valid.length === 0) {
      throw new Error("No valid presentations returned");
    }

    return { presentations: valid };
  });

  if (!result.success) {
    throw new Error(
      `Failed to generate presentations after ${result.attempts} attempts: ${result.error}`,
    );
  }

  return result.data;
}
