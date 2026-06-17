import config from "../vite.config";

describe("renderer packaging", () => {
  test("uses relative asset paths for Electron file:// loading", () => {
    expect(config).toMatchObject({
      base: "./"
    });
  });
});
