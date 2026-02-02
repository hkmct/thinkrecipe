"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";

type Status =
  | "idle"
  | "text_generating"
  | "photo_analyzing"
  | "regenerating"
  | "done"
  | "error";

export default function Home() {
  const [ingredients, setIngredients] = useState("");
  const [recipe, setRecipe] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [image, setImage] = useState<File | null>(null);
  const [detectedIngredients, setDetectedIngredients] = useState("");

  const [language, setLanguage] = useState<"English" | "中文">("English");
  const [diet, setDiet] = useState("normal"); // normal | lowCarb | highProtein | vegetarian
  const [time, setTime] = useState("30"); // "10" | "20" | "30"

  // ✅ Photo preview
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // ✅ Status UI
  const [status, setStatus] = useState<Status>("idle");

  const statusText = useMemo(() => {
    switch (status) {
      case "text_generating":
        return "🧠 Generating recipe from text…";
      case "photo_analyzing":
        return "🔍 Analyzing photo (detecting ingredients + generating recipe)…";
      case "regenerating":
        return "🧠 Regenerating recipe using edited ingredients…";
      case "done":
        return "✅ Done";
      case "error":
        return "⚠️ Something went wrong";
      default:
        return "Ready";
    }
  }, [status]);

  useEffect(() => {
    if (!image) {
      setImagePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(image);
    setImagePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  const buttonStyle: React.CSSProperties = {
    marginTop: 12,
    padding: "10px 14px",
    borderRadius: 10,
    border: "1px solid #ddd",
    cursor: "pointer",
    background: "white",
  };

  const sectionStyle: React.CSSProperties = {
    padding: 16,
    border: "1px solid #e5e7eb",
    borderRadius: 12,
    background: "#fff",
  };

  const chipBaseStyle: React.CSSProperties = {
    padding: "8px 10px",
    borderRadius: 999,
    border: "1px solid #ddd",
    background: "white",
    cursor: "pointer",
    fontSize: 14,
  };

  function isChipActive(chip: { diet?: string; time?: string }) {
    const dietMatch = chip.diet ? diet === chip.diet : true;
    const timeMatch = chip.time ? time === chip.time : true;
    return dietMatch && timeMatch;
  }

  const quickPresets: Array<{ label: string; diet?: string; time?: string }> = [
    { label: "Default", diet: "normal", time: "30" },
    { label: "10 mins quick", time: "10" },
    { label: "Low carb", diet: "lowCarb" },
    { label: "High protein", diet: "highProtein" },
    { label: "Vegetarian", diet: "vegetarian" },
  ];

  function applyPreset(p: { diet?: string; time?: string }) {
    if (p.diet) setDiet(p.diet);
    if (p.time) setTime(p.time);
  }

  async function onGenerate() {
    setError(null);
    setStatus("text_generating");
    setLoading(true);
    setRecipe("");
    setDetectedIngredients("");

    try {
      const res = await fetch("/api/recipe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ingredients, language, diet, time }),
      });

      const text = await res.text();
      let data: any;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(text);
      }

      if (!res.ok) throw new Error(data?.details || data?.error || "Request failed");

      setRecipe(data.recipe ?? "");
      setStatus("done");
    } catch (e: any) {
      setError(String(e?.message ?? e));
      setStatus("error");
    } finally {
      setLoading(false);
    }
  }

  async function onGenerateFromPhoto() {
    if (!image) return;

    setError(null);
    setStatus("photo_analyzing");
    setLoading(true);
    setRecipe("");
    setDetectedIngredients("");

    try {
      const formData = new FormData();
      formData.append("image", image);
      formData.append("language", language);
      formData.append("diet", diet);
      formData.append("time", time);

      const res = await fetch("/api/photo-recipe", {
        method: "POST",
        body: formData,
      });

      const text = await res.text();
      let data: any;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(text);
      }

      if (!res.ok) throw new Error(data?.details || data?.error || "Photo request failed");

      setDetectedIngredients(data.ingredients ?? "");
      setRecipe(data.recipe ?? "");
      setStatus("done");
    } catch (e: any) {
      setError(String(e?.message ?? e));
      setStatus("error");
    } finally {
      setLoading(false);
    }
  }

  async function onRegenerateFromDetected() {
    if (!detectedIngredients.trim()) return;

    setError(null);
    setStatus("regenerating");
    setLoading(true);
    setRecipe("");

    try {
      const res = await fetch("/api/recipe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ingredients: detectedIngredients,
          language,
          diet,
          time,
        }),
      });

      const text = await res.text();
      let data: any;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(text);
      }

      if (!res.ok) throw new Error(data?.details || data?.error || "Request failed");

      setRecipe(data.recipe ?? "");
      setStatus("done");
    } catch (e: any) {
      setError(String(e?.message ?? e));
      setStatus("error");
    } finally {
      setLoading(false);
    }
  }

  function removePhoto() {
    setImage(null);
    setImagePreviewUrl(null);
    setDetectedIngredients("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  // Simple step UI (visual only)
  const stepPill = (label: string, active: boolean) => (
    <span
      style={{
        padding: "6px 10px",
        borderRadius: 999,
        border: "1px solid",
        borderColor: active ? "#111" : "#ddd",
        background: active ? "#111" : "white",
        color: active ? "white" : "#333",
        fontSize: 13,
      }}
    >
      {label}
    </span>
  );

  return (
    <main style={{ maxWidth: 720, margin: "40px auto", padding: 16 }}>
      <h1 style={{ marginBottom: 8 }}>ThinkRecipe</h1>
      <p style={{ marginTop: 0, color: "#555" }}>
        Generate recipes from text ingredients or a photo.
      </p>

      {/* ✅ Status + Steps */}
      <div
        style={{
          marginTop: 12,
          marginBottom: 18,
          padding: 14,
          border: "1px solid #e5e7eb",
          borderRadius: 12,
          background: "#fafafa",
        }}
      >
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          {stepPill("1) Upload", !!image)}
          {stepPill("2) Detect", status === "photo_analyzing" || !!detectedIngredients)}
          {stepPill("3) Review/Edit", !!detectedIngredients)}
          {stepPill("4) Generate", status === "text_generating" || status === "regenerating" || !!recipe)}
        </div>
        <div style={{ marginTop: 10, color: "#333" }}>
          <strong>Status:</strong> {statusText}
        </div>
      </div>

      {/* Global controls */}
      <div
        style={{
          marginTop: 16,
          marginBottom: 20,
          padding: 14,
          border: "1px solid #e5e7eb",
          borderRadius: 12,
          background: "#fafafa",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <strong>Language:</strong>

          <label>
            <input
              type="radio"
              name="language"
              value="English"
              checked={language === "English"}
              onChange={() => setLanguage("English")}
              disabled={loading}
            />{" "}
            English
          </label>

          <label>
            <input
              type="radio"
              name="language"
              value="中文"
              checked={language === "中文"}
              onChange={() => setLanguage("中文")}
              disabled={loading}
            />{" "}
            繁體中文（香港）
          </label>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <strong>Quick presets:</strong>
          {quickPresets.map((p) => {
            const active = isChipActive({ diet: p.diet, time: p.time });
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => applyPreset(p)}
                disabled={loading}
                style={{
                  ...chipBaseStyle,
                  background: active ? "#111" : "white",
                  color: active ? "white" : "black",
                  borderColor: active ? "#111" : "#ddd",
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <label>
            <strong>Diet:</strong>{" "}
            <select value={diet} onChange={(e) => setDiet(e.target.value)} disabled={loading}>
              <option value="normal">No preference</option>
              <option value="lowCarb">Low carb</option>
              <option value="highProtein">High protein</option>
              <option value="vegetarian">Vegetarian</option>
            </select>
          </label>

          <label>
            <strong>Cooking time:</strong>{" "}
            <select value={time} onChange={(e) => setTime(e.target.value)} disabled={loading}>
              <option value="10">10 mins</option>
              <option value="20">20 mins</option>
              <option value="30">30 mins</option>
            </select>
          </label>
        </div>
      </div>

      {/* Text section */}
      <div style={sectionStyle}>
        <h3 style={{ marginTop: 0 }}>Text ingredients</h3>
        <textarea
          value={ingredients}
          onChange={(e) => setIngredients(e.target.value)}
          placeholder="egg, tomato, milk"
          rows={4}
          style={{
            width: "100%",
            padding: 12,
            borderRadius: 10,
            border: "1px solid #ddd",
          }}
          disabled={loading}
        />

        <button style={buttonStyle} onClick={onGenerate} disabled={loading || !ingredients.trim()}>
          {loading ? "Generating..." : "Generate from Text"}
        </button>
      </div>

      <div style={{ height: 18 }} />

      {/* Photo section */}
      <div style={sectionStyle}>
        <h3 style={{ marginTop: 0 }}>Upload ingredient photo</h3>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => setImage(e.target.files?.[0] ?? null)}
          disabled={loading}
        />

        {imagePreviewUrl && (
          <div
            style={{
              marginTop: 12,
              position: "relative",
              width: 240,
              height: 240,
              borderRadius: 12,
              overflow: "hidden",
              border: "1px solid #e5e7eb",
              background: "#fff",
            }}
          >
            <img
              src={imagePreviewUrl}
              alt="Uploaded preview"
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                display: "block",
              }}
            />
            <button
              type="button"
              onClick={removePhoto}
              aria-label="Remove photo"
              style={{
                position: "absolute",
                top: 8,
                right: 8,
                width: 32,
                height: 32,
                borderRadius: 999,
                border: "1px solid #ddd",
                background: "rgba(255,255,255,0.9)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 18,
                lineHeight: 1,
              }}
              disabled={loading}
            >
              ×
            </button>
          </div>
        )}

        <div>
          <button style={buttonStyle} onClick={onGenerateFromPhoto} disabled={loading || !image}>
            {loading ? "Generating..." : "Generate from Photo"}
          </button>
        </div>
      </div>

      {/* Result card */}
      <div
        style={{
          marginTop: 24,
          padding: 16,
          border: "1px solid #e5e7eb",
          borderRadius: 12,
          background: "#fafafa",
          lineHeight: 1.6,
        }}
      >
        <h3 style={{ marginTop: 0 }}>Result</h3>

        {error && (
          <p style={{ color: "crimson", marginTop: 8, marginBottom: 12 }}>
            ❌ {error}
          </p>
        )}

        {detectedIngredients && (
          <div style={{ marginBottom: 16 }}>
            <strong>Detected ingredients (editable):</strong>
            <textarea
              value={detectedIngredients}
              onChange={(e) => setDetectedIngredients(e.target.value)}
              rows={3}
              style={{
                width: "100%",
                padding: 10,
                marginTop: 8,
                borderRadius: 10,
                border: "1px solid #ddd",
              }}
              disabled={loading}
            />
            <button
              style={buttonStyle}
              onClick={onRegenerateFromDetected}
              disabled={loading || !detectedIngredients.trim()}
            >
              {loading ? "Generating..." : "Regenerate using edited ingredients"}
            </button>
          </div>
        )}

        {recipe ? (
          <ReactMarkdown>{recipe}</ReactMarkdown>
        ) : (
          <p style={{ marginBottom: 0 }}>Your recipe will show here.</p>
        )}
      </div>
    </main>
  );
}
