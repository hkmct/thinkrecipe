import { NextResponse } from "next/server";

function pickTextFromAzureChatCompletion(data: any) {
  return data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? "";
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();

    const language = String(formData.get("language") ?? "English");
    const lang =
      language === "中文"
        ? "Traditional Chinese (Hong Kong)"
        : "English";

    const image = formData.get("image");
    if (!image || !(image instanceof File)) {
      return NextResponse.json({ error: "Image file is required" }, { status: 400 });
    }

    // ...rest stays the same


    const endpoint = process.env.AZURE_OPENAI_ENDPOINT!;
    const deployment = process.env.AZURE_OPENAI_DEPLOYMENT!;
    const apiKey = process.env.AZURE_OPENAI_API_KEY!;
    const apiVersion = process.env.AZURE_OPENAI_API_VERSION!;

    if (!endpoint || !deployment || !apiKey || !apiVersion) {
      return NextResponse.json({ error: "Missing env vars" }, { status: 500 });
    }

    const url = `${endpoint.replace(/\/$/, "")}/openai/deployments/${deployment}/chat/completions?api-version=${apiVersion}`;

    // Convert image to base64
    const buffer = Buffer.from(await image.arrayBuffer());
    const base64Image = buffer.toString("base64");

    // ---------------------------
    // Step 1: Extract ingredients
    // ---------------------------
    const extractRes = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": apiKey },
      body: JSON.stringify({
        messages: [
          {
            role: "system",
            content:
              "You extract ingredients from images. Return ONLY a comma-separated list. No bullet points, no extra words.",
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "List the ingredients visible in this image as a comma-separated list.",
              },
              {
                type: "image_url",
                image_url: {
                  url: `data:${image.type};base64,${base64Image}`,
                },
              },
            ],
          },
        ],
        temperature: 0.2,
        max_tokens: 200,
      }),
    });

    if (!extractRes.ok) {
      const errText = await extractRes.text();
      return NextResponse.json(
        {
          error: "Azure extract step failed",
          status: extractRes.status,
          details: errText,
        },
        { status: extractRes.status }
      );
    }

    const extractData = await extractRes.json();
    const extracted = pickTextFromAzureChatCompletion(extractData).trim();
    const extractedClean = extracted.replace(/^ingredients?:/i, "").trim();

    const ingredients = extractedClean
      .replace(/\n/g, ", ")
      .replace(/•/g, "")
      .replace(/\s+/g, " ")
      .replace(/,\s*,/g, ",")
      .trim();

    if (!ingredients) {
      return NextResponse.json(
        { error: "Could not detect ingredients from the image." },
        { status: 500 }
      );
    }

    // ---------------------------
    // Step 2: Generate recipe
    // ---------------------------
    const recipeRes = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": apiKey },
      body: JSON.stringify({
        messages: [
          {
            role: "system",
            content: `You are a professional chef. RReply in ${lang}.
If ${lang} is Traditional Chinese (Hong Kong), use Traditional Chinese characters (繁體中文) with Hong Kong wording. Do NOT use Simplified Chinese.
Return a concise recipe in Markdown with sections: Title, Ingredients, Steps, Tips.
Use only the provided ingredients plus salt, pepper, oil, water allowed.`,
},
          {
            role: "user",
            content: `Ingredients: ${ingredients}`,
          },
        ],
        temperature: 0.7,
        max_tokens: 800,
      }),
    });

    if (!recipeRes.ok) {
      const errText = await recipeRes.text();
      return NextResponse.json(
        {
          error: "Azure recipe step failed",
          status: recipeRes.status,
          details: errText,
          ingredients,
        },
        { status: recipeRes.status }
      );
    }

    const recipeData = await recipeRes.json();
    const recipe = pickTextFromAzureChatCompletion(recipeData).trim();

    if (!recipe) {
      return NextResponse.json(
        { error: "No recipe returned from model", ingredients, raw: recipeData },
        { status: 500 }
      );
    }

    return NextResponse.json({ ingredients, recipe });
  } catch (e: any) {
    return NextResponse.json(
      { error: "Photo route crashed", details: String(e?.message ?? e) },
      { status: 500 }
    );
  }
}
