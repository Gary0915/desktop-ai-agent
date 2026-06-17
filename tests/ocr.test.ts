import { formatOcrBody, recognizeImageText, recognizeImageTextSafely } from "../src/main/ocr/ocr";

describe("OCR adapter", () => {
  test("uses the Tesseract worker API and terminates the worker", async () => {
    let terminated = false;
    const text = await recognizeImageText("screen.png", {
      languages: ["eng"],
      tesseract: {
        createWorker: async () => ({
          recognize: async (imagePath: string) => ({
            data: { text: `Text from ${imagePath}\n` }
          }),
          terminate: async () => {
            terminated = true;
          }
        })
      }
    });

    expect(text).toBe("Text from screen.png");
    expect(terminated).toBe(true);
  });

  test("returns a non-throwing result when OCR fails", async () => {
    const result = await recognizeImageTextSafely("screen.png", {
      tesseract: {
        createWorker: async () => {
          throw new Error("language data unavailable");
        }
      }
    });

    expect(result).toEqual({
      text: "",
      error: "language data unavailable"
    });
    expect(formatOcrBody(result)).toContain("OCR failed: language data unavailable");
  });
});
