/**
 * Convert an arbitrary string to kebab-case suitable for a post slug.
 * - lowercase
 * - non-alphanumeric → hyphen
 * - collapse repeated hyphens
 * - trim leading/trailing hyphens
 */
export function toKebabCase(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
