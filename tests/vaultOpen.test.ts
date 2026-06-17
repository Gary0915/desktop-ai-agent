import { getVaultOpenError } from "../src/main/vaultOpen";

describe("vault open result handling", () => {
  test("treats an empty shell.openPath result as success", () => {
    expect(getVaultOpenError("")).toBeUndefined();
  });

  test("turns shell.openPath failures into visible errors", () => {
    expect(getVaultOpenError("The system cannot find the path specified.")).toBe(
      "Could not open the vault folder: The system cannot find the path specified."
    );
  });
});
