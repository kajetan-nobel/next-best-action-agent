import minimist from "minimist";
import { DEFAULT_MODEL, DEFAULT_TEMPERATURE, type ConfigOptions } from "../config";

const DEFAULT_COUNT = 20;

function parseCount(value: unknown): number {
  const count = Number(value);
  if (!(count >= 1)) {
    throw new Error("--count must be >= 1");
  }
  return count;
}

function parseTemperature(value: unknown): number {
  const temperature = Number(value);
  if (!Number.isFinite(temperature) || temperature < 0 || temperature > 2) {
    throw new Error("--temperature must be a number between 0 and 2");
  }
  return temperature;
}

export function parseArgs(argv: string[]): ConfigOptions {
  const args = minimist(argv, {
    boolean: ["json", "debug"],
    string: ["model"],
    alias: { m: "model" },
    default: {
      count: DEFAULT_COUNT,
      model: process.env.OLLAMA_MODEL ?? DEFAULT_MODEL,
      temperature: DEFAULT_TEMPERATURE,
    },
  });

  return {
    count: parseCount(args.count),
    json: args.json,
    debug: args.debug,
    model: args.model,
    temperature: parseTemperature(args.temperature),
  };
}
