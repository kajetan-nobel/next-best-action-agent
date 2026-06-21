export interface IncomingItem {
  id: string;
  raw_text: string;
}

export interface ArrivedItem extends IncomingItem {
  arrived_at: string;
}

export type PriorityBucketLevel = 1 | 2 | 3 | 4;

export interface PriorityLevel {
  level: PriorityBucketLevel;
  name: string;
  description: string;
}

export type TriageResult = {
  id: string;
  category: string;
  action_required: string;
  level: PriorityBucketLevel;
  confidence: number;
  rationale: string;
  ambiguous?: TriageAmbiguity;
};

export interface TriageAmbiguity {
  between: [PriorityBucketLevel, PriorityBucketLevel];
  reason: string;
}

export interface DeadLetterEntry {
  item: IncomingItem;
  error: string;
  attempts: number;
}

export interface MainQueueTriageOutcome {
  kind: "main_queue";
  entry: TriageResult;
}

export interface NeedReviewTriageOutcome {
  kind: "need_review";
  entry: TriageResult;
}

export interface DeadLetterTriageOutcome {
  kind: "dead_letter";
  entry: DeadLetterEntry;
}

export type TriageOutcome =
  | MainQueueTriageOutcome
  | NeedReviewTriageOutcome
  | DeadLetterTriageOutcome;

export type TriageOutcomeKind = TriageOutcome["kind"];

export type QueuedCase = TriageResult & {
  raw_text: string;
  arrived_at: string;
};
