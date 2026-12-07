import { afterEach, describe, expect, it, vi } from "vitest";
import { dataRequest } from "./data-client";
import { validateRecord } from "./data-schema";
import { toPreferencesUpdate, type Preferences } from "./preferences";

// Shape of the row GET /api/data/user_preferences returns.
const loadedRow = {
  user_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  density: "comfortable",
  reduce_motion: true,
  time_zone: "Europe/Pristina",
  created_at: "2026-12-07T10:00:00.000Z",
  updated_at: "2026-12-07T10:00:00.000Z",
} as Preferences;

afterEach(() => vi.unstubAllGlobals());

describe("user preference saves", () => {
  it("sends exactly density, reduce_motion and time_zone", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ data: null }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await dataRequest("user_preferences", "PATCH", toPreferencesUpdate(loadedRow));

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/data/user_preferences");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toStrictEqual({
      density: "comfortable",
      reduce_motion: true,
      time_zone: "Europe/Pristina",
    });
  });

  it("produces an update the API accepts", () => {
    expect(validateRecord("user_preferences", toPreferencesUpdate(loadedRow), true).success).toBe(true);
  });

  it("API still rejects unknown fields such as user_id", () => {
    expect(validateRecord("user_preferences", loadedRow, true).success).toBe(false);
    expect(
      validateRecord(
        "user_preferences",
        { density: "compact", user_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
        true,
      ).success,
    ).toBe(false);
  });
});
