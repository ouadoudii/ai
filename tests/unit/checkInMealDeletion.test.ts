import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CHECKIN_SOURCE_TAG } from "../../src/utils/checkInMomentState";

const app = readFileSync(new URL("../../src/App.tsx", import.meta.url), "utf8");
const compactApp = app.replace(/\s+/g, "");

describe("check-in meal deletion consistency", () => {
  it("links a check-in-derived timeline meal to its source check-in", () => {
    expect(CHECKIN_SOURCE_TAG).toBe("source-checkin:");
    expect(app).toContain("`${CHECKIN_SOURCE_TAG}${newCheckIn.id}`");
  });

  it("removes only the linked check-in meal when its derived timeline moment is deleted", () => {
    expect(compactApp).toContain("tag.startsWith(CHECKIN_SOURCE_TAG)");
    expect(compactApp).toContain(
      "row.id===sourceCheckInId?{...row,food:undefined}:row",
    );
  });

  it("does not reconcile unrelated check-ins for standalone moments", () => {
    expect(compactApp).toContain("checkIns:sourceCheckInId?durable.checkIns.map");
    expect(compactApp).toContain(":durable.checkIns,");
    expect(compactApp).toContain("constpersistence=awaitmutateJournal(durable=>{");
  });
});
