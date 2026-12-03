import 'dotenv/config';
import { disconnectDatabase } from '../config/database.js';
import { categoriesService } from '../modules/categories/categories.service.js';

async function runSeed(): Promise<void> {
  const categories = await categoriesService.seedInitialCategories();
  console.log(`[seed:categories] Upserted ${categories.length} categories.`);
}

runSeed()
  .catch((error: unknown) => {
    console.error(
      '[seed:categories] Failed:',
      error instanceof Error ? error.message : String(error)
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
