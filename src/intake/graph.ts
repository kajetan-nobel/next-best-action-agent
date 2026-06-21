import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import type {
  ArrivedItem,
  IncomingItem,
  TriageOutcome,
} from "../types";
import { PriorityQueue, type QueueState } from "../queues/state";
import { classifyWithRetry } from "./classify";

export const IntakeGraphAnnotation = Annotation.Root({
  item: Annotation<IncomingItem | ArrivedItem>(),
  queue: Annotation<QueueState>(),
  outcome: Annotation<TriageOutcome | undefined>(),
});

export type IntakeGraphState = typeof IntakeGraphAnnotation.State;

export type StampArrivalNode = {
  input: Pick<IntakeGraphState, "item">;
  output: { item: ArrivedItem };
};

export type SafeguardValidateNode = {
  input: Pick<IntakeGraphState, "item"> & { item: ArrivedItem };
  output: { outcome: TriageOutcome };
};

export type EnqueueNode = {
  input: Pick<IntakeGraphState, "item" | "queue" | "outcome"> & {
    item: ArrivedItem;
    outcome: TriageOutcome;
  };
  output: { queue: QueueState };
};

export function isArrivedItem(
  item: IncomingItem | ArrivedItem,
): item is ArrivedItem {
  return "arrived_at" in item && item.arrived_at.length > 0;
}

function stampArrival(
  state: StampArrivalNode["input"],
): StampArrivalNode["output"] {
  return {
    item: {
      ...state.item,
      arrived_at: new Date().toISOString(),
    },
  };
}

async function safeguardValidateNode(
  state: IntakeGraphState,
): Promise<SafeguardValidateNode["output"]> {
  if (!isArrivedItem(state.item)) {
    throw new Error("Expected arrived item before classification");
  }

  const outcome = await classifyWithRetry(state.item);
  return { outcome };
}

function enqueueNode(state: IntakeGraphState): EnqueueNode["output"] {
  if (!isArrivedItem(state.item)) {
    throw new Error("Expected arrived item before enqueue");
  }
  if (!state.outcome) {
    throw new Error("Expected triage outcome before enqueue");
  }

  const pq = new PriorityQueue(state.queue);

  switch (state.outcome.kind) {
    case "dead_letter":
      pq.enqueueDeadLetter(state.outcome.entry);
      break;
    case "need_review":
      pq.enqueueNeedReview({
        ...state.outcome.entry,
        raw_text: state.item.raw_text,
        arrived_at: state.item.arrived_at,
      });
      break;
    case "main_queue":
      pq.enqueueMain({
        ...state.outcome.entry,
        raw_text: state.item.raw_text,
        arrived_at: state.item.arrived_at,
      });
      break;
  }

  return { queue: pq.list() };
}

export const intakeGraph = new StateGraph(IntakeGraphAnnotation)
  .addNode("stamp_arrival", stampArrival)
  .addNode("safeguard_validate", safeguardValidateNode)
  .addNode("enqueue", enqueueNode)
  .addEdge(START, "stamp_arrival")
  .addEdge("stamp_arrival", "safeguard_validate")
  .addEdge("safeguard_validate", "enqueue")
  .addEdge("enqueue", END)
  .compile();
