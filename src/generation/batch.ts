import { v4 as uuidv4 } from "uuid";
import type { IncomingItem } from "../types";
import { generateChunk } from "./chunk";

const CHUNK_SIZE = 3;

// Generate in small chunks (CHUNK_SIZE) instead of one LLM call: Ollama keeps
// JSON reliable at low counts, retries only lose a chunk, and the loop fills
// gaps when the model returns fewer or more presentations than requested.
export async function generateBatch(count: number) {
  const items: IncomingItem[] = [];

  while (items.length < count) {
    const remaining = count - items.length;
    const chunkCount = Math.min(remaining, CHUNK_SIZE);
    const { presentations } = await generateChunk(chunkCount);

    for (const presentation of presentations) {
      if (items.length >= count) break;
      items.push({
        id: uuidv4(),
        raw_text: presentation.raw_text.trim(),
      });
    }
  }

  return items;
}
