import { describe, it, expect } from "vitest";
import { detectDirection, stripMathSegments } from "./bidi";

describe("stripMathSegments", () => {
  it("removes inline math", () => {
    expect(stripMathSegments("שלום $E = mc^2$ עולם")).not.toContain("mc^2");
  });

  it("removes display math", () => {
    expect(stripMathSegments("לפני\n$$\n\\int_0^1 x\\,dx\n$$\nאחרי")).not.toContain("int");
  });

  it("keeps non-math text intact", () => {
    expect(stripMathSegments("plain text")).toBe("plain text");
  });
});

describe("strongDirection", () => {
  it("returns null when there are no strong characters", async () => {
    const { strongDirection } = await import("./bidi");
    expect(strongDirection("123 + 456")).toBeNull();
    expect(strongDirection("")).toBeNull();
  });

  it("classifies pure Hebrew and pure English", async () => {
    const { strongDirection } = await import("./bidi");
    expect(strongDirection("שלום עולם")).toBe("rtl");
    expect(strongDirection("hello world")).toBe("ltr");
  });
});

describe("detectDirection", () => {
  it("detects Hebrew as rtl", () => {
    expect(detectDirection("שלום עולם, זהו משפט בעברית")).toBe("rtl");
  });

  it("detects Arabic as rtl", () => {
    expect(detectDirection("مرحبا بالعالم هذه جملة عربية")).toBe("rtl");
  });

  it("detects English as ltr", () => {
    expect(detectDirection("Hello world, this is English")).toBe("ltr");
  });

  it("is not fooled by math-heavy RTL text", () => {
    // Latin letters inside equations must not flip the verdict to LTR.
    const text =
      "הנגזרת של $f(x) = x^2 + 3x$ היא $f'(x) = 2x + 3$ ולכן $$\\frac{d}{dx}\\left(x^2\\right) = 2x$$ וזה מסיים את ההוכחה";
    expect(detectDirection(text)).toBe("rtl");
  });

  it("treats a mostly-English doc with one Hebrew word as ltr", () => {
    expect(detectDirection("The word שלום means hello in Hebrew and this text is English")).toBe("ltr");
  });

  it("defaults to ltr on empty input", () => {
    expect(detectDirection("")).toBe("ltr");
    expect(detectDirection("123 + 456")).toBe("ltr");
  });
});
