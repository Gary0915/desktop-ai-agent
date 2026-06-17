import { formatUiAutomationContext, parseUiAutomationJson } from "../src/main/screen/uiAutomationReader";

describe("Windows UI Automation reader", () => {
  test("formats a UI Automation tree into compact screen context", () => {
    const context = formatUiAutomationContext({
      title: "Calculator",
      root: {
        name: "Calculator",
        controlType: "Window",
        className: "ApplicationFrameWindow",
        automationId: "",
        value: "",
        boundingRectangle: { x: 1, y: 2, width: 300, height: 400 },
        children: [
          {
            name: "Display is 42",
            controlType: "Text",
            className: "",
            automationId: "display",
            value: "42",
            boundingRectangle: { x: 10, y: 20, width: 50, height: 30 },
            children: []
          }
        ]
      }
    });

    expect(context).toContain("Window: Calculator");
    expect(context).toContain("Text: Display is 42");
    expect(context).toContain("value=42");
  });

  test("parses valid UI Automation JSON and reports invalid JSON errors", () => {
    expect(parseUiAutomationJson('{"title":"App","root":null}')).toMatchObject({ title: "App" });
    expect(() => parseUiAutomationJson("not json")).toThrow("Could not parse Windows UI Automation output");
  });
});
