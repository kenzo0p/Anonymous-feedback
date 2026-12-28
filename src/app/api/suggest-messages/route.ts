import { OpenAI } from "openai";
import { getServerSession } from "next-auth";
import { authOptions } from "../auth/[...nextauth]/options";
import { ratelimit, tooManyRequests } from "@/lib/ratelimit";

const PROMPT =
  "Create a list of three open-ended and engaging questions formatted as a single string. Each question should be separated by '||'. These questions are for an anonymous social messaging platform, like Qooh.me, and should be suitable for a diverse audience. Avoid personal or sensitive topics, focusing instead on universal themes that encourage friendly interaction. For example, your output should be structured like this: 'What’s a hobby you’ve recently started?||If you could have dinner with any historical figure, who would it be?||What’s a simple thing that makes you happy?'. Ensure the questions are intriguing, foster curiosity, and contribute to a positive and welcoming conversational environment.";

// Every call costs money, so it needs a signed-in user and a per-user limit.
export async function POST() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?._id;
  if (!userId) {
    return Response.json(
      { success: false, message: "Not authenticated" },
      { status: 401 }
    );
  }

  const { success, reset } = await ratelimit.suggest.limit(userId);
  if (!success) return tooManyRequests(reset);

  try {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const response = await openai.chat.completions.create({
      model: "gpt-6-luna",
      reasoning_effort: "low",
      messages: [{ role: "user", content: PROMPT }],
      // This model also spends tokens on thinking, so allow more than the answer.
      max_completion_tokens: 2_000,
      stream: true,
    });

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of response) {
            const text = chunk.choices?.[0]?.delta?.content;
            if (text) controller.enqueue(encoder.encode(text));
          }
          controller.close();
        } catch (error) {
          controller.error(error);
        }
      },
    });

    return new Response(stream, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  } catch (error) {
    // Log only the status: OpenAI errors carry account headers and key hints.
    console.error(
      "OpenAI suggestion request failed",
      error instanceof OpenAI.APIError ? error.status : "unknown error"
    );
    return Response.json(
      { success: false, message: "Suggestions are unavailable right now" },
      { status: 502 }
    );
  }
}
