import { describe, it, expect } from "vitest";
import { escapeIcsText } from "../calendar-export";

describe("escapeIcsText", () => {
  it("escapes backslashes before commas, semicolons, and newlines", () => {
    expect(escapeIcsText("A\\B, C; D\nE\r\nF\rG")).toBe(
      "A\\\\B\\, C\\; D\\nE\\nF\\nG"
    );
  });

  it("prevents iCalendar property injection via newlines", () => {
    const malicious = "Workshop\nMETHOD:CANCEL\r\nATTENDEE:evil@example.com";
    const escaped = escapeIcsText(malicious);
    expect(escaped).not.toContain("\n");
    expect(escaped).not.toContain("\r");
    expect(escaped).toBe("Workshop\\nMETHOD:CANCEL\\nATTENDEE:evil@example.com");
  });

  it("returns plain text unchanged when no special characters exist", () => {
    expect(escapeIcsText("Annual Tech Fest 2026")).toBe("Annual Tech Fest 2026");
  });
});
