import { RecipeDetail } from "@/components/recipe-detail";

export default async function Recipe({ params }: { params: Promise<{ id: string }> }) {
  return <RecipeDetail id={(await params).id} />;
}
