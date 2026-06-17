type DroppedFile = File & {
  path?: string;
};

export function getDroppedFilePaths(files: Iterable<File>, getPathForFile: (file: File) => string): string[] {
  return Array.from(files)
    .map((file) => resolveDroppedFilePath(file as DroppedFile, getPathForFile))
    .filter((filePath): filePath is string => Boolean(filePath));
}

function resolveDroppedFilePath(file: DroppedFile, getPathForFile: (file: File) => string): string | undefined {
  try {
    const electronPath = getPathForFile(file);
    if (electronPath) {
      return electronPath;
    }
  } catch {
    // Fall through to legacy File.path for older Electron builds.
  }

  return file.path;
}
