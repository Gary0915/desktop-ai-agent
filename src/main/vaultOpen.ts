export function getVaultOpenError(openPathResult: string): string | undefined {
  const error = openPathResult.trim();
  if (!error) {
    return undefined;
  }

  return `Could not open the vault folder: ${error}`;
}
