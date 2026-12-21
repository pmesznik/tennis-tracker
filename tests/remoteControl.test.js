import { describe, it, expect } from "vitest";
import { evaluate, OFFLINE_GRACE_MS } from "../src/remoteControl.js";

const ctx = { versionCode: 83, deviceId: "abcd1234", now: 1e12, checkedAt: 1e12 };
describe("evaluate", () => {
  it("wpuszcza bez konfiguracji", () => { expect(evaluate(null, ctx)).toBe(null); expect(evaluate({}, ctx)).toBe(null); });
  it("wyłącznik globalny", () => expect(evaluate({ enabled: false }, ctx)).toBe("off"));
  it("blokada urządzenia, tylko tego", () => {
    expect(evaluate({ blocked: { abcd1234: true } }, ctx)).toBe("blocked");
    expect(evaluate({ blocked: { other000: true } }, ctx)).toBe(null);
  });
  it("minimalna wersja", () => {
    expect(evaluate({ minVersion: 84 }, ctx)).toBe("old");
    expect(evaluate({ minVersion: 83 }, ctx)).toBe(null);
  });
  it("karencja offline", () => {
    expect(evaluate(null, { ...ctx, checkedAt: ctx.now - OFFLINE_GRACE_MS })).toBe(null);
    expect(evaluate(null, { ...ctx, checkedAt: ctx.now - OFFLINE_GRACE_MS - 1 })).toBe("offline");
  });
});
