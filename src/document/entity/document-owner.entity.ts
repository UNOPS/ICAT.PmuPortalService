export enum DocumentOwner {
  Project = 1,
  Country = 2,
  LearningMaterial = 3,
}

export function isDocumentOwnerName(value: unknown): value is keyof typeof DocumentOwner {
  return (
    typeof value === 'string' &&
    typeof DocumentOwner[value as keyof typeof DocumentOwner] === 'number'
  );
}
