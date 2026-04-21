// tests/unit/xml-parser.test.ts
import { describe, it, expect } from "vitest";
import { parseDataGoKrXml, type DataGoKrResponse } from "../../src/api/xml-parser.js";

const SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<response>
  <header>
    <resultCode>00</resultCode>
    <resultMsg>NORMAL SERVICE.</resultMsg>
  </header>
  <body>
    <items>
      <item>
        <year>2024</year>
        <ministryCode>1100000</ministryCode>
        <ministryName>기획재정부</ministryName>
        <totalBudget>100000000000</totalBudget>
      </item>
      <item>
        <year>2024</year>
        <ministryCode>1200000</ministryCode>
        <ministryName>교육부</ministryName>
        <totalBudget>90000000000</totalBudget>
      </item>
    </items>
    <numOfRows>10</numOfRows>
    <pageNo>1</pageNo>
    <totalCount>2</totalCount>
  </body>
</response>`;

describe("parseDataGoKrXml", () => {
  it("정상 XML을 파싱하여 items 배열과 totalCount를 반환한다", () => {
    const result = parseDataGoKrXml(SAMPLE_XML);
    expect(result.totalCount).toBe(2);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({
      year: "2024",
      ministryCode: "1100000",
      ministryName: "기획재정부",
    });
  });

  it("resultCode가 00이 아니면 에러를 던진다", () => {
    const errorXml = `<response><header><resultCode>99</resultCode><resultMsg>SERVICE ERROR.</resultMsg></header></response>`;
    expect(() => parseDataGoKrXml(errorXml)).toThrow("SERVICE ERROR.");
  });

  it("items가 비어 있으면 빈 배열을 반환한다", () => {
    const emptyXml = `<response>
      <header><resultCode>00</resultCode><resultMsg>NORMAL SERVICE.</resultMsg></header>
      <body><items></items><totalCount>0</totalCount></body>
    </response>`;
    const result = parseDataGoKrXml(emptyXml);
    expect(result.rows).toHaveLength(0);
    expect(result.totalCount).toBe(0);
  });
});
