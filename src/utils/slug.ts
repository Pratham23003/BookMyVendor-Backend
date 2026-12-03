import crypto from 'node:crypto';

export function slugify(input: string): string {
  const normalized = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized || 'item';
}

export async function generateUniqueSlug(
  baseInput: string,
  slugExists: (candidate: string) => Promise<boolean>
): Promise<string> {
  const baseSlug = slugify(baseInput);
  if (!(await slugExists(baseSlug))) {
    return baseSlug;
  }

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const suffix = crypto.randomBytes(2).toString('hex');
    const candidate = `${baseSlug}-${suffix}`;
    if (!(await slugExists(candidate))) {
      return candidate;
    }
  }

  return `${baseSlug}-${Date.now().toString(36)}`;
}
