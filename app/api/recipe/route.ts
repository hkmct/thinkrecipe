import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { ingredients, language, diet, time } = await req.json();

    // Language mapping
    const lang = language === "中文" ? "Traditional Chinese (Hong Kong)" : "English";

    // Diet rules
    const dietRule =
      diet === "vegetarian"
        ? "Make it vegetarian (no meat/seafood)."
        : diet === "lowCarb"
        ? "Prefer low-carb choices."
        : diet === "highProtein"
        ? "Prefer higher protein."
        : "No special diet preference.";

    // Time rules
    const timeRule =
      time === "10"
        ? "Recipe should be doable in ~10 minutes."
        : "Recipe should be doable in ~30 minutes.";

    // 1) Validate ingredients
    if (typeof ingredients !== "string") {
      return NextResponse.json(
        { error: "Missing 'ingredients' (string) in request body." },
        { status: 400 }
      );
    }

    const cleaned = ingredients.trim();
    if (!cleaned) {
      return NextResponse.json({ error: "Ingredients cannot be empty." }, { status: 400 });
    }

    if (cleaned.length > 800) {
      return NextResponse.json(
        { error: "Ingredients too long. Please keep under 800 characters." },
        { status: 413 }
      );
    }

    // 2) Env vars
    const endpoint = process.env.AZURE_OPENAI_ENDPOINT;
    const deployment = process.env.AZURE_OPENAI_DEPLOYMENT;
    const apiKey = process.env.AZURE_OPENAI_API_KEY;
    const apiVersion = process.env.AZURE_OPENAI_API_VERSION;

    if (!endpoint || !deployment || !apiKey || !apiVersion) {
      return NextResponse.json(
        {
          error: "Missing env vars",
          missing: {
            AZURE_OPENAI_ENDPOINT: !endpoint,
            AZURE_OPENAI_DEPLOYMENT: !deployment,
            AZURE_OPENAI_API_KEY: !apiKey,
            AZURE_OPENAI_API_VERSION: !apiVersion,
          },
        },
        { status: 500 }
      );
    }

    const url = `${endpoint.replace(/\/$/, "")}/openai/deployments/${deployment}/chat/completions?api-version=${apiVersion}`;

    // 3) System prompt (language + constraints)
    const hkChineseRule =
      lang.includes("Traditional")
        ? "Use Traditional Chinese characters (繁體中文) with Hong Kong wording. Do NOT use Simplified Chinese."
        : "";

    const systemPrompt = `You are a professional chef.
Reply in ${lang}.
${hkChineseRule}
Return Markdown with: Title, Ingredients, Steps, Tips.
Constraints:
- ${dietRule}
- ${timeRule}
Use only the provided ingredients plus salt, pepper, oil, water allowed.`;

    // 4) Call Azure
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Ingredients: ${cleaned}` },
        ],
        temperature: 0.7,
        max_tokens: 700,
      }),
    });

    // 5) Handle Azure errors
    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: "Azure OpenAI request failed", status: res.status, details: errText },
        { status: res.status }
      );
    }

    // 6) Parse response
    const data = await res.json();
    const recipe =
      data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? null;

    if (!recipe) {
      return NextResponse.json({ error: "No recipe returned", raw: data }, { status: 500 });
    }

    return NextResponse.json({ recipe });
  } catch (e: any) {
    return NextResponse.json(
      { error: "Route crashed", details: String(e?.message ?? e) },
      { status: 500 }
    );
  }
}
