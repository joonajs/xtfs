export const FOLDER_SEP = ' › ';

export function joinFolderPath(prefix: string, name: string): string {
  return prefix ? `${prefix}${FOLDER_SEP}${name}` : name;
}

export function splitItemPath(rawName: string): { folders: string[]; basename: string } {
  const parts = rawName
    .split(/ › |\//)
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length <= 1) {
    return { folders: [], basename: rawName };
  }

  return {
    folders: parts.slice(0, -1),
    basename: parts[parts.length - 1]!,
  };
}

export function toZipRelativePath(rawName: string): string {
  const { folders, basename } = splitItemPath(rawName);
  return folders.length > 0 ? `${folders.join('/')}/${basename}` : basename;
}
