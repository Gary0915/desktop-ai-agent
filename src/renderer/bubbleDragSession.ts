export interface BubbleDragUpdate {
  x: number;
  y: number;
  dragging: boolean;
}

export interface BubbleDragFinish {
  clicked: boolean;
  dragged: boolean;
}

const DRAG_THRESHOLD = 4;

export interface BubbleDragSessionInput {
  startPointerX: number;
  startPointerY: number;
  startWindowX: number;
  startWindowY: number;
}

export function createBubbleDragSession(input: BubbleDragSessionInput) {
  const offsetX = input.startPointerX - input.startWindowX;
  const offsetY = input.startPointerY - input.startWindowY;
  let totalX = 0;
  let totalY = 0;

  return {
    update(nextX: number, nextY: number): BubbleDragUpdate {
      const deltaX = nextX - input.startPointerX;
      const deltaY = nextY - input.startPointerY;
      totalX = deltaX;
      totalY = deltaY;
      const dragging = Math.abs(deltaX) + Math.abs(deltaY) > DRAG_THRESHOLD;

      return {
        x: dragging ? nextX - offsetX : input.startWindowX,
        y: dragging ? nextY - offsetY : input.startWindowY,
        dragging
      };
    },
    finish(): BubbleDragFinish {
      const dragged = Math.abs(totalX) + Math.abs(totalY) > DRAG_THRESHOLD;
      return {
        clicked: !dragged,
        dragged
      };
    }
  };
}
