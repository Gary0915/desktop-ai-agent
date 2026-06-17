import { getImportFileDialogOptions } from "../src/main/fileDialog";

describe("file import dialog", () => {
  test("allows selecting all supported document and image types", () => {
    const options = getImportFileDialogOptions();

    expect(options.properties).toEqual(["openFile", "multiSelections"]);
    expect(options.filters?.[0]).toMatchObject({
      name: "Supported files"
    });
    expect(options.filters?.[0]?.extensions).toEqual(
      expect.arrayContaining(["pdf", "docx", "txt", "md", "csv", "xlsx", "pptx", "png", "jpg", "jpeg", "webp"])
    );
  });
});
