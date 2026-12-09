import { afterEach, describe, expect, it, vi } from "vitest";
import { dataRequest } from "./data-client";
import { runExclusive } from "./run-exclusive";

const note = {
  project_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  title: "Checked CI run",
  body_markdown: "Passed.",
  kind: "note",
  source_key: "verification:dddddddd-dddd-4ddd-8ddd-dddddddddddd",
};

describe("runExclusive", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends one request when the save button is clicked twice", async () => {
    let finish: (response: Response) => void = () => {};
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; }));
    vi.stubGlobal("fetch", fetchMock);
    const lock = { current: false };
    const click = () => runExclusive(lock, async () => { await dataRequest("project_documents", "POST", note); });

    const first = click();
    const second = click();
    expect(await second).toBe(false);
    finish(new Response(JSON.stringify({ data: note }), { status: 201 }));
    expect(await first).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("allows a new save once the previous one finished, including after a failure", async () => {
    const lock = { current: false };
    await expect(runExclusive(lock, async () => { throw new Error("Could not save the record."); })).rejects.toThrow("Could not save");
    expect(lock.current).toBe(false);
    const task = vi.fn(async () => {});
    expect(await runExclusive(lock, task)).toBe(true);
    expect(task).toHaveBeenCalledTimes(1);
  });
});
