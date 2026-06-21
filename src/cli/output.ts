import pc from "picocolors";
import { priorityNameForLevel } from "../intake/priority";
import type { PriorityBucketLevel, TriageOutcome } from "../types";
import type { PriorityQueue } from "../queues/state";

function colorForLevel(level: PriorityBucketLevel): (text: string) => string {
  switch (level) {
    case 1:
      return (text) => pc.bold(pc.red(text));
    case 2:
      return pc.yellow;
    case 3:
      return pc.blue;
    case 4:
      return pc.gray;
  }
}

export function levelTag(level: PriorityBucketLevel): string {
  return colorForLevel(level)(`L${level} (${priorityNameForLevel(level)})`);
}

const LOGO = [
  "  _   _           _          ____            _                     _   _             ",
  " | \\ | |         | |        |  _ \\          | |          /\\       | | (_)            ",
  " |  \\| | _____  _| |_ ______| |_) | ___  ___| |_ ______ /  \\   ___| |_ _  ___  _ __  ",
  " | . ` |/ _ \\ \\/ / __|______|  _ < / _ \\/ __| __|______/ /\\ \\ / __| __| |/ _ \\| '_ \\ ",
  " | |\\  |  __/>  <| |_       | |_) |  __/\\__ \\ |_      / ____ \\ (__| |_| | (_) | | | |",
  " |_| \\_|\\___/_/\\_\\\\__|      |____/ \\___||___/\\__|    /_/    \\_\\___|\\__|_|\\___/|_| |_|",
].join("\n");

export function banner(): string {
  return pc.bold(`${LOGO}\n`);
}

export function formatGenerating(count: number): string {
  return pc.dim(`Generating ${count} synthetic presentations...\n`);
}

function formatRouting(kind: TriageOutcome["kind"]): string {
  switch (kind) {
    case "main_queue":
      return pc.green("main_queue");
    case "need_review":
      return pc.magenta("need_review");
    case "dead_letter":
      return pc.red("dead_letter");
  }
}

export function formatNextUp(pq: PriorityQueue): string {
  const next = pq.peek();
  if (!next) return pc.dim("(empty)");
  return `${levelTag(next.level)} ${pc.cyan(next.category)} — ${pc.dim(next.raw_text)}`;
}

function formatOutcome(outcome: TriageOutcome): string[] {
  if (outcome.kind === "dead_letter") {
    return [
      `  → ${formatRouting(outcome.kind)}: ${pc.red(outcome.entry.error)}`,
    ];
  }

  const tr = outcome.entry;
  const lines = [
    `  → ${formatRouting(outcome.kind)}: ${levelTag(tr.level)} ${pc.cyan(tr.category)} (conf=${tr.confidence.toFixed(2)})`,
    `    action: ${pc.dim(tr.action_required)}`,
  ];

  if (tr.ambiguous) {
    lines.push(
      `    ambiguous [${tr.ambiguous.between.join(", ")}]: ${pc.dim(tr.ambiguous.reason)}`,
    );
  }

  return lines;
}

export function formatItemTrace(
  index: number,
  total: number,
  rawText: string,
  outcome: TriageOutcome,
  pq: PriorityQueue,
): string[] {
  return [
    pc.bold(`[${index + 1}/${total}]`) + ` ${pc.dim(rawText)}`,
    ...formatOutcome(outcome),
    `  next: ${formatNextUp(pq)}`,
  ];
}

export function formatSummary(pq: PriorityQueue): string[] {
  const snapshot = pq.list();
  const lines: string[] = [
    pc.bold("\nQueue summary"),
    `  next: ${formatNextUp(pq)}`,
    "",
  ];

  for (const level of [1, 2, 3, 4] as const) {
    const cases = snapshot.buckets[level];
    if (cases.length === 0) continue;

    lines.push(`${levelTag(level)} (${cases.length})`);
    for (const c of cases) {
      lines.push(
        `  · ${pc.cyan(c.category)} — ${pc.dim(c.action_required)}`,
        `    ${pc.dim(c.raw_text)}`,
      );
    }
  }

  if (snapshot.needReview.length > 0) {
    lines.push("", pc.magenta(`Need review (${snapshot.needReview.length})`));
    for (const c of snapshot.needReview) {
      const ambiguous = c.ambiguous
        ? ` ambiguous [${c.ambiguous.between.join(", ")}]`
        : "";
      const unknown = c.category.toLowerCase() === "unknown" ? " unknown category" : "";
      const reason = c.ambiguous?.reason ?? c.rationale;
      lines.push(
        `  · ${levelTag(c.level)} ${pc.cyan(c.category)} (conf=${c.confidence.toFixed(2)}${ambiguous}${unknown})`,
        `    action: ${pc.dim(c.action_required)}`,
        `    reason: ${pc.dim(reason)}`,
      );
    }
  }

  if (snapshot.deadLetter.length > 0) {
    lines.push("", pc.red(`Dead letter (${snapshot.deadLetter.length})`));
    for (const d of snapshot.deadLetter) {
      lines.push(`  · ${pc.dim(d.error)}`);
    }
  }

  return lines;
}
