import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "./csv";

describe("csv", () => {
  it("quotes separators, quotes and line breaks", () => {
    expect(csvCell("Ruiz; Ana")).toBe('"Ruiz; Ana"');
    expect(csvCell('Dice "hola"')).toBe('"Dice ""hola"""');
    expect(csvCell("línea 1\nlínea 2")).toBe('"línea 1\nlínea 2"');
    expect(csvCell("Ana")).toBe("Ana");
  });

  it("neutralises cells Excel would run as formulas", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell("+34 600 000 000")).toBe("'+34 600 000 000");
    expect(csvCell("@ana")).toBe("'@ana");
    expect(csvCell(-3)).toBe("-3");
  });

  it("writes a BOM, semicolons and CRLF; empty cells for null", () => {
    expect(toCsv([["a", null, 2]])).toBe("\uFEFFa;;2\r\n");
  });
});
