import { RecipeDetail } from "@/components/recipe-detail";
import { requirePageUser } from "@/lib/auth/session";

export default async function Recipe({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePageUser(`/recipes/${id}`);
  return <RecipeDetail id={id} />;
}
