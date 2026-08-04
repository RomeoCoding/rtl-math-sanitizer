import { describe, it, expect } from "vitest";
import { collapseMathSteps, countCollapsibleSteps, normalizeDisplayMath } from "./mathSteps";

const alignedBlock = `Intro text.

$$
\\begin{aligned}
x^2 + 4x &= 12 \\\\
x^2 + 4x - 12 &= 0 \\\\
(x + 6)(x - 2) &= 0 \\\\
x &= -6 \\\\
x &= 2
\\end{aligned}
$$

Done.`;

const consecutiveBlocks = `שלב ראשון:

$$a = b + c$$

$$b = 2c$$

$$a = 3c$$

$$c = \\frac{a}{3}$$

סוף.`;

describe("collapseMathSteps", () => {
  it("collapses middle lines of a multi-line aligned block, keeping first and last", () => {
    const { text, hiddenCount } = collapseMathSteps(alignedBlock);
    expect(text).toContain("x^2 + 4x &= 12");
    expect(text).toContain("x &= 2");
    expect(text).not.toContain("(x + 6)(x - 2)");
    expect(text).toContain("\\vdots");
    expect(hiddenCount).toBe(3);
  });

  it("collapses runs of 3+ consecutive display blocks to first + vdots + last", () => {
    const { text, hiddenCount } = collapseMathSteps(consecutiveBlocks);
    expect(text).toContain("a = b + c");
    expect(text).toContain("c = \\frac{a}{3}");
    expect(text).not.toContain("b = 2c");
    expect(text).toContain("\\vdots");
    expect(hiddenCount).toBe(2);
  });

  it("leaves short blocks untouched", () => {
    const short = "Text $$x = 1$$ more text";
    const { text, hiddenCount } = collapseMathSteps(short);
    expect(text).toBe(short);
    expect(hiddenCount).toBe(0);
  });

  it("leaves inline math untouched", () => {
    const inline = "שלום $a+b$ וגם $c+d$ וגם $e+f$ עולם";
    expect(collapseMathSteps(inline).text).toBe(inline);
  });
});

describe("normalizeDisplayMath", () => {
  it("expands standalone single-line $$...$$ to fenced form", () => {
    expect(normalizeDisplayMath("$$x = 1$$")).toBe("$$\nx = 1\n$$");
  });

  it("leaves true inline usage inside a sentence alone", () => {
    const s = "the value $$x$$ appears mid-sentence";
    expect(normalizeDisplayMath(s)).toBe(s);
  });

  it("leaves already-fenced blocks alone", () => {
    const s = "$$\nx = 1\n$$";
    expect(normalizeDisplayMath(s)).toBe(s);
  });
});

describe("countCollapsibleSteps", () => {
  it("counts hidden steps without mutating", () => {
    expect(countCollapsibleSteps(alignedBlock)).toBe(3);
    expect(countCollapsibleSteps("no math here")).toBe(0);
  });
});
