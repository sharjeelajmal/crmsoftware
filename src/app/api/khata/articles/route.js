import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { route, ok, parseBody } from "@/lib/api";
import { articleRecipeSchema } from "@/lib/validation";
import { actorOf } from "@/lib/wages";
import { ARTICLE_RECIPES, articleCostRows, articleRecipes } from "@/lib/khata";
import { articleKey, articleStitchCosts } from "@/constants/wages";

/**
 * GET /api/khata/articles — admin only. What one piece of each article costs to stitch: its operation list (set by
 * the owner) and every operation worked on it, at the latest rate, added up (see articleStitchCosts).
 */
export const GET = route(async () => {
  const db = await getDb();
  const [rows, recipes, operations] = await Promise.all([
    articleCostRows(db),
    articleRecipes(db),
    db
      .collection("operations")
      .find({}, { projection: { name: 1 } })
      .toArray(),
  ]);
  return ok(articleStitchCosts(rows, recipes, operations));
});

/**
 * PUT /api/khata/articles  { article, items: [{ operationId, rate }] } — admin only. Sets an article's operation list
 * ("Set operations"); an empty list removes it (the article then shows only the operations worked on it).
 */
export const PUT = route(async (request, { session }) => {
  const { article, items } = await parseBody(request, articleRecipeSchema);
  const key = articleKey(article);
  const db = await getDb();
  if (items.length === 0) {
    await db.collection(ARTICLE_RECIPES).deleteOne({ key });
    return ok({ key, article, items: [] });
  }
  const doc = {
    key,
    article,
    items: items.map((item) => ({ operationId: new ObjectId(item.operationId), rate: item.rate })),
    updatedAt: new Date(),
    updatedBy: actorOf(session),
  };
  await db.collection(ARTICLE_RECIPES).updateOne({ key }, { $set: doc }, { upsert: true });
  return ok(doc);
});
