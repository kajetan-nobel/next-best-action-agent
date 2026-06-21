import { parseArgs } from "./cli/parse-args";
import { Config, setConfig } from "./config";
import {
  banner,
  formatGenerating,
  formatItemTrace,
  formatSummary,
} from "./cli/output";
import { generateBatch } from "./generation/batch";
import { PriorityQueue } from "./queues/state";
import { intakeGraph } from "./intake/graph";

async function run(config: Config): Promise<void> {
  const { count, json } = config;

  if (!json) {
    console.log(banner());
    console.log(formatGenerating(count));
  }

  let queue = new PriorityQueue();
  const items = await generateBatch(count);

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const output = await intakeGraph.invoke({ item, queue: queue.list() });
    queue = new PriorityQueue(output.queue);

    if (!json && output.outcome) {
      for (const line of formatItemTrace(
        i,
        items.length,
        item.raw_text,
        output.outcome,
        queue,
      )) {
        console.log(line);
      }
      console.log("");
    }
  }

  if (json) {
    console.log(JSON.stringify(queue.list(), null, 2));
  } else {
    for (const line of formatSummary(queue)) {
      console.log(line);
    }
  }
}

const config = new Config(parseArgs(process.argv.slice(2)));
setConfig(config);

run(config).catch((err) => {
  console.error("Failed:", err);
  process.exit(1);
});
