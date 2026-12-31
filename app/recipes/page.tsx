import { RecipesPage } from "@/components/recipes-page";
import { requirePageUser } from "@/lib/auth/session";

export default async function Recipes() {
  await requirePageUser("/recipes");
  return <RecipesPage />;
}
