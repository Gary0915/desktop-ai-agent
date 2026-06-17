import { createBubbleDragSession } from "../src/renderer/bubbleDragSession";

describe("bubble drag session", () => {
  test("treats tiny pointer movement as a click", () => {
    const session = createBubbleDragSession({
      startPointerX: 100,
      startPointerY: 100,
      startWindowX: 80,
      startWindowY: 70
    });
    const update = session.update(102, 101);

    expect(update).toEqual({ x: 80, y: 70, dragging: false });
    expect(session.finish()).toEqual({ clicked: true, dragged: false });
  });

  test("positions the bubble from the current pointer and original pointer offset", () => {
    const session = createBubbleDragSession({
      startPointerX: 120,
      startPointerY: 120,
      startWindowX: 100,
      startWindowY: 90
    });

    expect(session.update(150, 148)).toEqual({ x: 130, y: 118, dragging: true });
    expect(session.update(164, 155)).toEqual({ x: 144, y: 125, dragging: true });
    expect(session.finish()).toEqual({ clicked: false, dragged: true });
  });
});
