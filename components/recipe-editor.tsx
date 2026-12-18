"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { RecipeCosts } from "@/components/recipe-costs";
import { AlertIcon } from "@/components/icons";
import { Card, PageHead, Stepper } from "@/components/ui";
import { sendJson } from "@/lib/client/fetch";
import { formatUsd } from "@/lib/format";
import type { RecipeEstimate } from "@/lib/recipes/estimate";
import type { RecipeRecord } from "@/lib/recipes/validation";

const EXAMPLE = {
  name: "Madeleines",
  servings: 20,
  sourceUrl: "https://sugarspunrun.com/madeleines/",
  ingredientsText: `10 Tablespoons (141 g) unsalted butter, cut into pieces
2 large eggs, room temperature
½ cup (100 g) granulated sugar
3 Tablespoons light brown sugar, firmly packed
2 teaspoons vanilla extract
⅛ teaspoon salt
1 ¼ cup (155g) all-purpose flour
Powdered sugar for dusting (optional)`
};

const PLACEHOLDER = `One ingredient per line, as a recipe writes it:
2 cups (250 g) all-purpose flour
3 large eggs
1 tsp salt

or as CSV (item, amount):
item,weight
onion,300 g
chicken thighs,1.5 lb`;

/** Create a recipe (no `recipe`) or edit one. Prices the ingredients before saving. */
export function RecipeEditor({ recipe, onSaved, onCancel }: {
  recipe?: RecipeRecord;
  onSaved?: (r: RecipeRecord) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(recipe?.name ?? "");
  const [servings, setServings] = useState(recipe?.servings ?? 4);
  const [text, setText] = useState(recipe?.ingredientsText ?? "");
  const [sourceUrl, setSourceUrl] = useState(recipe?.sourceUrl ?? "");
  const [preview, setPreview] = useState<RecipeEstimate | null>(null);
  const [busy, setBusy] = useState<"" | "pricing" | "saving">("");
  const [error, setError] = useState("");

  async function price() {
    setBusy("pricing");
    setError("");
    try {
      setPreview((await sendJson<{ estimate: RecipeEstimate }>("/api/recipes/estimate", "POST", { ingredientsText: text })).estimate);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not price the recipe");
    } finally {
      setBusy("");
    }
  }

  async function save() {
    setBusy("saving");
    setError("");
    const body = { name, servings, ingredientsText: text, sourceUrl: sourceUrl.trim() || null };
    try {
      const { recipe: saved } = recipe
        ? await sendJson<{ recipe: RecipeRecord }>(`/api/recipes/${recipe.id}`, "PATCH", body)
        : await sendJson<{ recipe: RecipeRecord }>("/api/recipes", "POST", body);
      if (onSaved) onSaved(saved);
      else router.push(`/recipes/${saved.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the recipe");
      setBusy("");
    }
  }

  return (
    <div className="page">
      <PageHead
        title={recipe ? "Edit recipe" : "New recipe"}
        sub="Ingredients are priced from what you've bought; anything else uses a typical Trader Joe's or Safeway price."
        actions={
          !recipe && !text ? (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setName(EXAMPLE.name);
                setServings(EXAMPLE.servings);
                setText(EXAMPLE.ingredientsText);
                setSourceUrl(EXAMPLE.sourceUrl);
              }}
            >
              Try an example
            </button>
          ) : null
        }
      />
      {error ? (
        <div className="alert alert-error" role="alert">
          <AlertIcon size={18} /> {error}
        </div>
      ) : null}
      <div className="grid-2" style={{ alignItems: "start" }}>
        <Card>
          <div className="stack" style={{ gap: 16 }}>
            <label className="field">
              Name
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Chicken tinga tacos" />
            </label>
            <div className="field">
              Servings
              <Stepper label="Servings" value={servings} onChange={setServings} />
            </div>
            <label className="field">
              Ingredients
              <textarea
                className="textarea"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setPreview(null);
                }}
                placeholder={PLACEHOLDER}
                spellCheck={false}
              />
            </label>
            <label className="field">
              Source link (optional)
              <input className="input" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://…" />
            </label>
            <div className="row" style={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
              {onCancel ? (
                <button type="button" className="btn btn-ghost" onClick={onCancel}>
                  Cancel
                </button>
              ) : null}
              <button type="button" className="btn" onClick={price} disabled={!text.trim() || Boolean(busy)}>
                {busy === "pricing" ? "Pricing…" : "Price it"}
              </button>
              <button type="button" className="btn btn-primary" onClick={save} disabled={!text.trim() || !name.trim() || Boolean(busy)}>
                {busy === "saving" ? "Saving…" : "Save recipe"}
              </button>
            </div>
          </div>
        </Card>
        <Card
          title={preview ? `${formatUsd(Math.round(preview.totalCents / servings))} per serving` : "Cost preview"}
          sub={preview ? `${formatUsd(preview.totalCents)} for the whole recipe, ${servings} servings` : "Press “Price it” to see the cost before saving."}
        >
          {preview ? <RecipeCosts estimate={preview} /> : <p className="muted small">Nothing priced yet.</p>}
        </Card>
      </div>
    </div>
  );
}
