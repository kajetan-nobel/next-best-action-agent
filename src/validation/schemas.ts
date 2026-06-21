import { z } from "zod";

const PriorityBucketLevelSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);

export const TriageAmbiguitySchema = z.object({
  between: z.tuple([PriorityBucketLevelSchema, PriorityBucketLevelSchema]),
  reason: z.string().min(1),
});

export const IncomingItemSchema = z.object({
  id: z.string().uuid(),
  raw_text: z.string().min(1),
});

export const TriageResultSchema = z.object({
  id: z.string().uuid(),
  category: z.string().min(1),
  action_required: z.string().min(1),
  level: PriorityBucketLevelSchema,
  confidence: z.number().min(0).max(1),
  rationale: z.string().min(1),
  ambiguous: TriageAmbiguitySchema.optional(),
});

export const QueuedCaseSchema = TriageResultSchema.and(
  z.object({
    raw_text: z.string().min(1),
    arrived_at: z.string().min(1),
  }),
);

export const DeadLetterEntrySchema = z.object({
  item: IncomingItemSchema,
  error: z.string().min(1),
  attempts: z.number().int().positive(),
});

function resolveActionRequired(
  parsed: Record<string, unknown>,
): string | undefined {
  const candidates = [
    parsed.action_required,
    parsed.action,
    parsed.next_action,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string") {
      const trimmed = candidate.trim();
      if (trimmed.length > 0) {
        return trimmed;
      }
    }
  }

  return undefined;
}

function resolveRationale(parsed: Record<string, unknown>): string | undefined {
  const candidates = [parsed.rationale, parsed.reasoning, parsed.reason];
  for (const candidate of candidates) {
    if (typeof candidate === "string") {
      const trimmed = candidate.trim();
      if (trimmed.length > 0) {
        return trimmed;
      }
    }
  }

  const category =
    typeof parsed.category === "string" ? parsed.category.trim() : "";
  const level = parsed.level;
  if (
    category.length > 0 &&
    (level === 1 || level === 2 || level === 3 || level === 4)
  ) {
    return `${category}: classified as level ${level} based on presentation severity.`;
  }

  return undefined;
}

export const TriageResultParseSchema = z.preprocess((value) => {
  if (typeof value !== "object" || value === null) return value;

  const parsed = { ...(value as Record<string, unknown>) };

  if (parsed.ambiguous === null || parsed.ambiguous === "") {
    delete parsed.ambiguous;
  }

  if (parsed.is_ambiguous === true && parsed.ambiguous === undefined) {
    const between = parsed.ambiguous_between;
    if (Array.isArray(between) && between.length === 2) {
      parsed.ambiguous = {
        between,
        reason:
          typeof parsed.rationale === "string" && parsed.rationale.trim().length > 0
            ? parsed.rationale
            : "Classification uncertain between adjacent priority levels.",
      };
    }
  }

  const ambiguous = parsed.ambiguous;

  if (typeof ambiguous === "object" && ambiguous !== null) {
    const betweenRaw = (ambiguous as Record<string, unknown>).between;
    const reason = (ambiguous as Record<string, unknown>).reason;
    const level = parsed.level;

    const between = Array.isArray(betweenRaw)
      ? betweenRaw.map((l) => Number(l))
      : [];

    const invalidBetween =
      between.length !== 2 ||
      between.some((l) => l !== 1 && l !== 2 && l !== 3 && l !== 4) ||
      Math.abs(between[1] - between[0]) !== 1;

    const chosenLevel =
      level === 1 || level === 2 || level === 3 || level === 4
        ? level
        : undefined;

    const excludesChosenLevel =
      chosenLevel !== undefined &&
      between[0] !== chosenLevel &&
      between[1] !== chosenLevel;

    if (
      invalidBetween ||
      excludesChosenLevel ||
      typeof reason !== "string" ||
      reason.trim().length === 0
    ) {
      delete parsed.ambiguous;
    } else {
      parsed.ambiguous = {
        between: [Math.min(between[0], between[1]), Math.max(between[0], between[1])],
        reason: reason.trim(),
      };
    }
  }

  delete parsed.is_ambiguous;
  delete parsed.ambiguous_between;

  const rationale = resolveRationale(parsed);
  if (rationale !== undefined) {
    parsed.rationale = rationale;
  }

  const actionRequired = resolveActionRequired(parsed);
  if (actionRequired !== undefined) {
    parsed.action_required = actionRequired;
  }

  return parsed;
}, TriageResultSchema);
