import { describe, it, expect } from "vitest";
import { wrapSelection, toggleLinePrefix } from "./mdFormat";

describe("wrapSelection", () => {
  it("wraps the selection in markers", () => {
    const r = wrapSelection("שלום עולם", 0, 4, "**");
    expect(r.text).toBe("**שלום** עולם");
    // Selection stays on the original word (inside the markers).
    expect(r.selStart).toBe(2);
    expect(r.selEnd).toBe(6);
  });

  it("unwraps when the selection is already wrapped (toggle)", () => {
    const r = wrapSelection("**שלום** עולם", 2, 6, "**");
    expect(r.text).toBe("שלום עולם");
    expect(r.selStart).toBe(0);
    expect(r.selEnd).toBe(4);
  });

  it("uses distinct open/close markers for math", () => {
    const r = wrapSelection("x^2 + y", 0, 3, "$");
    expect(r.text).toBe("$x^2$ + y");
  });

  it("inserts a placeholder when nothing is selected", () => {
    const r = wrapSelection("שלום ", 5, 5, "**", "טקסט");
    expect(r.text).toBe("שלום **טקסט**");
    // Placeholder is selected so typing replaces it.
    expect(r.selStart).toBe(7);
    expect(r.selEnd).toBe(11);
  });
});

describe("toggleLinePrefix", () => {
  it("adds a heading prefix to the current line", () => {
    const r = toggleLinePrefix("שורה ראשונה\nשורה שנייה", 13, 13, "## ");
    expect(r.text).toBe("שורה ראשונה\n## שורה שנייה");
  });

  it("removes the prefix when already present (toggle)", () => {
    const r = toggleLinePrefix("## כותרת", 4, 4, "## ");
    expect(r.text).toBe("כותרת");
  });

  it("swaps a different heading level instead of stacking", () => {
    const r = toggleLinePrefix("# כותרת", 3, 3, "## ");
    expect(r.text).toBe("## כותרת");
  });

  it("prefixes every selected line for lists", () => {
    const r = toggleLinePrefix("אחת\nשתיים\nשלוש", 0, 14, "- ");
    expect(r.text).toBe("- אחת\n- שתיים\n- שלוש");
  });

  it("removes list prefixes from every selected line when all have them", () => {
    const r = toggleLinePrefix("- אחת\n- שתיים", 0, 13, "- ");
    expect(r.text).toBe("אחת\nשתיים");
  });
});
