import { RecipeEditor } from "@/components/recipe-editor";
import { requirePageUser } from "@/lib/auth/session";

export default async function NewRecipe() {
  await requirePageUser("/recipes/new");
  return <RecipeEditor />;
}
