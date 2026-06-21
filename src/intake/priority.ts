import type { PriorityBucketLevel, PriorityLevel } from "../types";

export const PRIORITY_LEVELS: PriorityLevel[] = [
  {
    level: 1,
    name: "Emergency",
    description:
      "Life-threatening or time-critical presentation requiring immediate intervention (e.g. cardiac arrest, severe trauma, anaphylaxis).",
  },
  {
    level: 2,
    name: "Urgent",
    description:
      "Serious condition needing prompt assessment within minutes (e.g. chest pain, stroke symptoms, severe pain).",
  },
  {
    level: 3,
    name: "Standard",
    description:
      "Stable but clinically significant presentation suitable for routine ED workflow (e.g. moderate injury, fever, laceration).",
  },
  {
    level: 4,
    name: "Non-urgent",
    description:
      "Minor complaint appropriate for lower-acuity care or self-care guidance (e.g. mild rash, prescription refill, minor sprain).",
  },
];

export function priorityNameForLevel(level: PriorityBucketLevel): string {
  const found = PRIORITY_LEVELS.find((p) => p.level === level);
  return found?.name ?? `Level ${level}`;
}

export function formatPriorityLevelsForPrompt(): string {
  return PRIORITY_LEVELS.map(
    (p) => `${p.level} - ${p.name}: ${p.description}`,
  ).join("\n");
}
