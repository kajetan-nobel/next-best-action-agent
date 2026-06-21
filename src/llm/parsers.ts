export function messageContentToText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .filter(
        (part): part is { type: "text"; text: string } =>
          typeof part === "object" &&
          part !== null &&
          "type" in part &&
          part.type === "text" &&
          "text" in part &&
          typeof part.text === "string",
      )
      .map((part) => part.text)
      .join("");
  }
  return "";
}

export function parseJsonFromText(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error("Empty model response");
  }

  const fenced =
    trimmed.match(/^```(?:json)?\s*([\s\S]*?)```$/)?.[1] ??
    trimmed.match(/```json\s*([\s\S]*?)```/)?.[1];

  const jsonText = (fenced ?? trimmed).trim();

  try {
    return JSON.parse(jsonText);
  } catch {
    throw new Error("Failed to parse JSON from model response");
  }
}
