-- CreateTable
CREATE TABLE "PantryUse" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "productKey" TEXT NOT NULL,
    "grams" DOUBLE PRECISION,
    "recipeId" TEXT,
    "usedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PantryUse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PantryUse_userId_usedAt_idx" ON "PantryUse"("userId", "usedAt");

-- CreateIndex
CREATE INDEX "PantryUse_recipeId_usedAt_idx" ON "PantryUse"("recipeId", "usedAt");

-- AddForeignKey
ALTER TABLE "PantryUse" ADD CONSTRAINT "PantryUse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PantryUse" ADD CONSTRAINT "PantryUse_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE SET NULL ON UPDATE CASCADE;
