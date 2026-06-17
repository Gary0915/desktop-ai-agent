export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

const WINDOW_MARGIN = 16;
const BUBBLE_MARGIN = 24;
const PANEL_GAP = 12;

export function getDefaultBubbleBounds(workArea: Rect, bubbleSize: Size): Rect {
  return {
    x: workArea.x + workArea.width - bubbleSize.width - BUBBLE_MARGIN,
    y: workArea.y + workArea.height - bubbleSize.height - BUBBLE_MARGIN,
    width: bubbleSize.width,
    height: bubbleSize.height
  };
}

export function getPanelBoundsNearBubble(bubbleBounds: Rect, panelSize: Size, workArea: Rect): Rect {
  const preferredLeftX = bubbleBounds.x - panelSize.width - PANEL_GAP;
  const preferredRightX = bubbleBounds.x + bubbleBounds.width + PANEL_GAP;
  const hasRoomOnLeft = preferredLeftX >= workArea.x + WINDOW_MARGIN;
  const x = hasRoomOnLeft ? preferredLeftX : preferredRightX;
  const y = bubbleBounds.y + bubbleBounds.height - panelSize.height;

  return {
    x: clamp(x, workArea.x + WINDOW_MARGIN, workArea.x + workArea.width - panelSize.width - WINDOW_MARGIN),
    y: clamp(y, workArea.y + WINDOW_MARGIN, workArea.y + workArea.height - panelSize.height - WINDOW_MARGIN),
    width: panelSize.width,
    height: panelSize.height
  };
}

export function getDraggedBubbleBounds(bubbleBounds: Rect, delta: Point, workArea: Rect): Rect {
  return getPositionedBubbleBounds(
    {
      x: bubbleBounds.x + delta.x,
      y: bubbleBounds.y + delta.y
    },
    bubbleBounds,
    workArea
  );
}

export function getPositionedBubbleBounds(position: Point, bubbleSize: Size, workArea: Rect): Rect {
  return {
    x: clamp(position.x, workArea.x + WINDOW_MARGIN, workArea.x + workArea.width - bubbleSize.width - WINDOW_MARGIN),
    y: clamp(position.y, workArea.y + WINDOW_MARGIN, workArea.y + workArea.height - bubbleSize.height - WINDOW_MARGIN),
    width: bubbleSize.width,
    height: bubbleSize.height
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
