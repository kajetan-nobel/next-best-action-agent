import type {
  DeadLetterEntry,
  PriorityBucketLevel,
  QueuedCase,
} from "../types";

export interface QueueState {
  buckets: Record<PriorityBucketLevel, QueuedCase[]>;
  needReview: QueuedCase[];
  deadLetter: DeadLetterEntry[];
}

export class PriorityQueue {
  private state: QueueState;

  constructor(initialState?: QueueState) {
    this.state = initialState ?? {
      buckets: { 1: [], 2: [], 3: [], 4: [] },
      needReview: [],
      deadLetter: [],
    };
  }

  list(): QueueState {
    return this.state;
  }

  enqueueMain(queuedCase: QueuedCase): void {
    this.state.buckets[queuedCase.level].push(queuedCase);
  }

  enqueueNeedReview(queuedCase: QueuedCase): void {
    this.state.needReview.push(queuedCase);
  }

  enqueueDeadLetter(entry: DeadLetterEntry): void {
    this.state.deadLetter.push(entry);
  }

  peek(): QueuedCase | undefined {
    for (const level of [1, 2, 3, 4] as const) {
      const bucket = this.state.buckets[level];
      if (bucket.length > 0) {
        return bucket[0];
      }
    }
    return undefined;
  }

  pop(): QueuedCase | undefined {
    for (const level of [1, 2, 3, 4] as const) {
      const bucket = this.state.buckets[level];
      if (bucket.length > 0) {
        return bucket.shift();
      }
    }
    return undefined;
  }
}
