import type { OpenDialogOptions } from "electron";

export const SUPPORTED_IMPORT_EXTENSIONS = [
  "pdf",
  "docx",
  "txt",
  "md",
  "csv",
  "xlsx",
  "xls",
  "pptx",
  "png",
  "jpg",
  "jpeg",
  "webp"
];

export function getImportFileDialogOptions(): OpenDialogOptions {
  return {
    title: "Import files",
    properties: ["openFile", "multiSelections"],
    filters: [
      {
        name: "Supported files",
        extensions: SUPPORTED_IMPORT_EXTENSIONS
      }
    ]
  };
}
