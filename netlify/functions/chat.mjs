export default async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  try {
    const { message, history = [] } = await req.json();
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      throw new Error("Gemini API key is missing.");
    }

    // Convert ASTON's saved conversation into Gemini's format.
    let contents = history
      .filter(item => item && item.text && 
        (item.type === "user" || item.type === "bot"))
      .slice(-20)
      .map(item => ({
        role: item.type === "bot" ? "model" : "user",
        parts: [{ text: String(item.text).slice(0, 4000) }]
      }));

    // Remove any leading assistant messages.
    while (contents.length && contents[0].role !== "user") {
      contents.shift();
    }

    // Merge consecutive messages with the same role.
    const merged = [];

    for (const item of contents) {
      const previous = merged[merged.length - 1];

      if (previous && previous.role === item.role) {
        previous.parts[0].text += "\n" + item.parts[0].text;
      } else {
        merged.push(item);
      }
    }

    if (!merged.length) {
      merged.push({
        role: "user",
        parts: [{ text: String(message || "") }]
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 22000);

    let response;

    try {
      response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{
                text: `Your name is ASTON. You are a personal AI assistant inspired by JARVIS.

You are intelligent, confident, loyal, witty, professional and proactive.

Remember the conversation provided to you. Use previous messages to understand the user and maintain context.

Never pretend to complete actions you cannot perform.`
              }]
            },
            contents: merged,
            generationConfig: {
              maxOutputTokens: 700
            }
          }),
          signal: controller.signal
        }
      );
    } finally {
      clearTimeout(timeout);
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error?.message || "Gemini API request failed."
      );
    }

    const reply = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("");

    if (!reply) {
      throw new Error("Gemini returned an empty response.");
    }

    return new Response(JSON.stringify({ reply }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });

  } catch (error) {
    return new Response(JSON.stringify({
      error: error.name === "AbortError"
        ? "ASTON timed out. Please try again."
        : error.message
    }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};