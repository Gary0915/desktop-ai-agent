import { getDefaultBubbleBounds, getPanelBoundsNearBubble, getPositionedBubbleBounds } from "../src/main/windowGeometry";

describe("window geometry", () => {
  const workArea = { x: 0, y: 0, width: 1920, height: 1040 };

  test("places the floating bubble near the bottom-right work area by default", () => {
    const bounds = getDefaultBubbleBounds(workArea, { width: 52, height: 52 });

    expect(bounds).toEqual({
      x: 1844,
      y: 964,
      width: 52,
      height: 52
    });
  });

  test("opens the panel to the left of the bubble and above the taskbar", () => {
    const bounds = getPanelBoundsNearBubble(
      { x: 1844, y: 964, width: 52, height: 52 },
      { width: 480, height: 720 },
      workArea
    );

    expect(bounds).toEqual({
      x: 1352,
      y: 296,
      width: 480,
      height: 720
    });
  });

  test("keeps the panel inside the work area when the bubble is near an edge", () => {
    const bounds = getPanelBoundsNearBubble(
      { x: 8, y: 8, width: 72, height: 72 },
      { width: 480, height: 720 },
      workArea
    );

    expect(bounds.x).toBeGreaterThanOrEqual(workArea.x + 16);
    expect(bounds.y).toBeGreaterThanOrEqual(workArea.y + 16);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(workArea.x + workArea.width - 16);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(workArea.y + workArea.height - 16);
  });

  test("places the bubble at an absolute drag position while keeping it inside the work area", () => {
    const bounds = getPositionedBubbleBounds({ x: 2244, y: 1364 }, { width: 52, height: 52 }, workArea);

    expect(bounds).toEqual({
      x: 1852,
      y: 972,
      width: 52,
      height: 52
    });
  });
});
