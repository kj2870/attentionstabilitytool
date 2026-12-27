import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activateProfile, clearActiveProfile, loadHistory, saveSession, saveSessionNote, syncHistory, type SessionRecord } from "./storage";

const api = vi.hoisted(() => ({
  getUser: vi.fn(),
  upsert: vi.fn(),
  limit: vi.fn(),
}));

vi.mock("./supabase", () => ({
  supabase: {
    auth: { getUser: api.getUser },
    from: () => ({
      upsert: api.upsert,
      select: () => ({ eq: () => ({ order: () => ({ limit: api.limit }) }) }),
    }),
  },
}));

const sit: SessionRecord = {
  id: "sit-a",
  date: "2026-12-24T12:00:00Z",
  durationMin: 11,
  feeling: "",
};

beforeEach(() => {
  const items = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
  });
  vi.stubGlobal("window", new EventTarget());
  api.getUser.mockResolvedValue({ data: { user: { id: "a" } }, error: null });
  api.upsert.mockResolvedValue({ error: null });
  api.limit.mockResolvedValue({ data: [], error: null });
  activateProfile("a");
});

afterEach(() => {
  clearActiveProfile();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("account-scoped practice sync", () => {
  it("keeps cached records separate and blocks stale writes after changing account", async () => {
    saveSession("a", sit);
    activateProfile("b");
    saveSessionNote("a", sit.id, "stale note");
    await syncHistory("a");
    expect(loadHistory()).toEqual([]);
    expect(api.upsert).not.toHaveBeenCalled();

    activateProfile("a");
    expect(loadHistory()).toEqual([sit]);
  });

  it("preserves an offline note and retries the full row after reconnecting", async () => {
    saveSession("a", sit);
    saveSessionNote("a", sit.id, "Offline note");
    api.upsert.mockResolvedValueOnce({ error: new Error("offline") });

    await expect(syncHistory("a")).rejects.toThrow("offline");
    expect(loadHistory()[0].note).toBe("Offline note");

    await syncHistory("a");
    expect(api.upsert).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: sit.id, user_id: "a", note: "Offline note" }),
      { onConflict: "id" },
    );
    api.upsert.mockClear();
    await syncHistory("a");
    expect(api.upsert).not.toHaveBeenCalled();
  });

  it("brings in a cloud note for an existing sit and retains its cached gaze samples", async () => {
    saveSession("a", { ...sit, gazeStabilitySamples: [1, 0, 1] });
    await syncHistory("a");
    api.limit.mockResolvedValue({
      data: [{ id: sit.id, date: sit.date, duration_min: 11, note: "From another device" }],
      error: null,
    });
    await syncHistory("a");
    expect(loadHistory()[0]).toMatchObject({ note: "From another device", gazeStabilitySamples: [1, 0, 1] });
  });

  it("leaves a note pending if it was added during an upload", async () => {
    saveSession("a", sit);
    api.upsert.mockImplementationOnce(async () => {
      saveSessionNote("a", sit.id, "Added during upload");
      return { error: null };
    });
    await syncHistory("a");
    await syncHistory("a");
    expect(api.upsert).toHaveBeenCalledTimes(2);
    expect(api.upsert).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: sit.id, note: "Added during upload" }),
      { onConflict: "id" },
    );
  });

  it("does not let one rejected sit block the others", async () => {
    saveSession("a", sit);
    saveSession("a", { ...sit, id: "sit-b" });
    api.upsert.mockImplementation(async (row: { id: string }) => ({ error: row.id === "sit-a" ? new Error("bad row") : null }));
    api.limit.mockResolvedValue({ data: [{ id: "from-phone", date: sit.date, duration_min: 11 }], error: null });
    await expect(syncHistory("a")).rejects.toThrow("bad row");
    expect(api.upsert.mock.calls.map(([row]) => row.id)).toContain("sit-b");
    expect(loadHistory().map(r => r.id)).toContain("from-phone");
    api.upsert.mockClear();
    await expect(syncHistory("a")).rejects.toThrow("bad row");
    expect(api.upsert).toHaveBeenCalledTimes(1);
  });

  it("keeps a sit and still syncs it when the browser refuses storage", async () => {
    localStorage.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
    saveSession("a", sit);
    expect(loadHistory()).toEqual([sit]);
    await syncHistory("a");
    expect(api.upsert).toHaveBeenCalledWith(expect.objectContaining({ id: sit.id }), { onConflict: "id" });
  });
});
