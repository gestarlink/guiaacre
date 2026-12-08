const knownPlaceholderImageIds = [
  "photo-1517248135467-4c7edcad34c4",
  "photo-1441984904996-e0b6ba687e04",
];

export function isRealBusinessPhoto(src: string | null | undefined): src is string {
  if (!src) return false;
  return !knownPlaceholderImageIds.some((placeholderId) => src.includes(placeholderId));
}
