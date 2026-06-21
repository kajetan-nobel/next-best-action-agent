import { ChatOllama } from "@langchain/ollama";
import { z, type ZodTypeAny } from "zod";
import { DEFAULT_MODEL, DEFAULT_TEMPERATURE, getConfig } from "../config";
import { messageContentToText, parseJsonFromText } from "./parsers";

export interface LlmAdapter {
  invokeJson<S extends ZodTypeAny>(prompt: string, zodSchema: S): Promise<z.infer<S>>;
  invokeJson(prompt: string, zodSchema?: undefined): Promise<unknown>;
}

export function createLlmAdapter(): LlmAdapter {
  const model = new ChatOllama({
    model: getConfig("model", DEFAULT_MODEL),
    temperature: getConfig("temperature", DEFAULT_TEMPERATURE),
  });

  return {
    async invokeJson<S extends ZodTypeAny>(
      prompt: string,
      zodSchema?: S,
    ): Promise<S extends ZodTypeAny ? z.infer<S> : unknown> {
      if (getConfig("debug", false)) console.debug("\n", "[LLM:prompt]", prompt, "\n");
      const response = await model.withConfig({ format: "json" }).invoke(prompt);
      const text = messageContentToText(response.content);
      const raw = parseJsonFromText(text);
      if (getConfig("debug", false)) console.debug("\n", "[LLM:response]:", JSON.stringify(raw, null, 2), "\n");
      return (zodSchema ? zodSchema.parse(raw) : raw) as S extends ZodTypeAny
        ? z.infer<S>
        : unknown;
    },
  };
}
