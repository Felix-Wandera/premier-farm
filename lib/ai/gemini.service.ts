import { GoogleGenerativeAI, HarmBlockThreshold, HarmCategory } from "@google/generative-ai";

export interface GeminiGenerateRequest {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: "application/json" | "text/plain";
}

/**
 * Dedicated Google Gemini client for server-side ranch report synthesis.
 * Strictly throws on missing API keys or provider errors (no silent fallback).
 */
export async function generateGeminiText(request: GeminiGenerateRequest): Promise<string> {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to your environment variables or uncheck AI Executive Summaries & Section Breakdowns to generate a data-only report."
    );
  }

  const modelName = (process.env.GEMINI_MODEL || "gemini-2.0-flash").trim();

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: modelName,
      systemInstruction: request.systemPrompt,
      safetySettings: [
        {
          category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
          threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
        },
        {
          category: HarmCategory.HARM_CATEGORY_HARASSMENT,
          threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
        },
        {
          category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
          threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
        },
        {
          category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
          threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
        },
      ],
    });

    const result = await model.generateContent({
      contents: [{ role: "user", parts: [{ text: request.userPrompt }] }],
      generationConfig: {
        temperature: request.temperature ?? 0.2,
        // Generous ceiling so thinking/reasoning Gemini models don't exhaust maxOutputTokens before emitting JSON
        maxOutputTokens: request.maxOutputTokens ?? 8192,
        responseMimeType: request.responseMimeType ?? "application/json",
      },
    });

    const response = result.response;
    const candidate = response.candidates?.[0];
    const finishReason = candidate?.finishReason;
    const blockReason = response.promptFeedback?.blockReason;

    // Extract text defensively from non-thought parts if response.text() is empty
    let text = "";
    try {
      text = response.text();
    } catch {
      text = "";
    }

    if (!text.trim() && candidate?.content?.parts?.length) {
      text = candidate.content.parts
        .map((p) => (typeof p.text === "string" ? p.text : ""))
        .join("")
        .trim();
    }

    if (!text || !text.trim()) {
      const usage = response.usageMetadata as
        | {
            promptTokenCount?: number;
            candidatesTokenCount?: number;
            totalTokenCount?: number;
            thoughtsTokenCount?: number;
          }
        | undefined;

      const details: string[] = [];
      if (blockReason) details.push(`promptBlocked=${blockReason}`);
      if (finishReason) details.push(`finishReason=${finishReason}`);
      if (usage?.thoughtsTokenCount) details.push(`thoughtsTokens=${usage.thoughtsTokenCount}`);
      if (usage?.candidatesTokenCount !== undefined) {
        details.push(`outputTokens=${usage.candidatesTokenCount}`);
      }

      console.error(`[GeminiService] Empty text from ${modelName}:`, {
        finishReason,
        blockReason,
        usage,
        candidateCount: response.candidates?.length ?? 0,
      });

      const reasonHint =
        finishReason === "MAX_TOKENS"
          ? "The model hit its output token limit while reasoning before emitting the JSON response."
          : blockReason || finishReason === "SAFETY"
            ? "The request or response was blocked by safety filters."
            : "No text content was returned by the model.";

      throw new Error(
        `Gemini (${modelName}) returned an empty response. ${reasonHint}${
          details.length > 0 ? ` [${details.join(", ")}]` : ""
        }`
      );
    }

    return text;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[GeminiService] Generation failed (${modelName}):`, message);
    throw new Error(`Report summary synthesis failed (${modelName}): ${message}`);
  }
}
