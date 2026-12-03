import { describe, expect, it } from "vitest";
import { directAccountStatus, pendingDirectAccount } from "@/lib/direct-mt5";

describe("direct MT5 safety rules", () => {
  it("creates only pending investor metadata without credentials or telemetry", () => {
    expect(pendingDirectAccount("owner", " Broker-Demo ", " 001234 ")).toEqual({
      user_id: "owner", platform: "MT5", broker_server: "Broker-Demo", account_login: "001234", access_mode: "investor", connection_status: "pending",
    });
  });
  it("requires a broker server", () => {
    expect(() => pendingDirectAccount("owner", " ", "123")).toThrow();
  });
  it("rejects non-numeric account logins", () => {
    for (const login of ["", "123abc", "12 34", "-123", "1.23"]) {
      expect(() => pendingDirectAccount("owner", "Broker-Demo", login)).toThrow();
    }
  });
  it("pending records cannot be shown connected", () => {
    expect(directAccountStatus({ connection_status: "pending", last_sync_at: null }).confirmed).toBe(false);
  });
  it("requires a real sync timestamp as well as connected status", () => {
    for (const last_sync_at of [null, "invalid", "2027-01-01T00:00:00Z"]) {
      expect(directAccountStatus({ connection_status: "connected", last_sync_at }, Date.parse("2026-11-13T07:28:00Z")).confirmed).toBe(false);
    }
    expect(directAccountStatus({ connection_status: "connected", last_sync_at: "2026-11-13T07:00:00Z" }, Date.parse("2026-11-13T07:28:00Z")).confirmed).toBe(true);
  });
  it("does not treat a disconnected record with sync history as connected", () => {
    expect(directAccountStatus({ connection_status: "disconnected", last_sync_at: "2026-11-13T07:00:00Z" }).confirmed).toBe(false);
  });
});

