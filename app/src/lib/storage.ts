import { supabase } from "./supabase";

export type SessionFeeling = "Calm" | "Neutral" | "Restless" | "";

export type SessionRecord = {
  id: string;
  date: string;
  durationMin: number;
  // Legacy fields — kept optional so older locally-cached records still load,
  // but no longer written by new sits and no longer persisted remotely.
  timeOfDay?: "Morning" | "Midday" | "Night";
  attentionScore?: number;
  grade?: "A" | "B" | "C";
  feeling: SessionFeeling;
  blinkCount?: number;
  avgDrift?: number;
  avgRecovery?: number;
  // New gaze metrics (Phase 1 — measurement infrastructure).
  // Longest unbroken held-gaze in seconds across all gaze segments this session.
  longestGazeSec?: number;
  // Sum of all held-gaze seconds across all gaze segments this session.
  totalStillnessSec?: number;
  // Blinks per minute averaged over the gaze phases only.
  blinkRateDuringGaze?: number;
  // Per-second 0/1 stability samples across all gaze rounds in order. Used to
  // draw the within-session steadiness arc. ~180 entries (4 rounds × 45s).
  gazeStabilitySamples?: number[];
  // Optional free-form note from the user, treated as developer feedback.
  note?: string;
  // IDs of milestones that became newly satisfied in this session.
  newMilestones?: string[];
};

export type LocalProfile = {
  id: string;
  history: SessionRecord[];
  pendingSessions?: Record<string, SessionRecord>;
};

const PROFILES_KEY = "drishti_profiles";
let activeAccountId: string | null = null;

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;

  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// Used only when the browser refuses storage (full, or blocked by settings), so
// a finished sit can still sync instead of crashing the page.
let unsaved: LocalProfile[] | null = null;

export function loadProfiles(): LocalProfile[] {
  if (unsaved) return unsaved;
  try {
    return safeParse<LocalProfile[]>(localStorage.getItem(PROFILES_KEY), []);
  } catch {
    return [];
  }
}

export function saveProfiles(profiles: LocalProfile[]) {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
    unsaved = null;
  } catch {
    unsaved = profiles;
  }
}

export function activateProfile(accountId: string) {
  const profiles = loadProfiles();
  // Legacy profile IDs were random and had no verified account owner.
  // Keep that data on disk, and rebuild the signed-in view from owned rows.
  if (!profiles.some(profile => profile.id === accountId)) {
    profiles.push({ id: accountId, history: [] });
    saveProfiles(profiles);
  }
  activeAccountId = accountId;
}

export function clearActiveProfile() {
  activeAccountId = null;
}

function getProfile(accountId: string): LocalProfile | undefined {
  return loadProfiles().find(profile => profile.id === accountId);
}

export function getActiveProfile(): LocalProfile | null {
  return activeAccountId ? getProfile(activeAccountId) ?? null : null;
}

function updateProfile(accountId: string, updater: (profile: LocalProfile) => LocalProfile) {
  if (accountId !== activeAccountId) return;
  const profiles = loadProfiles();
  const index = profiles.findIndex(profile => profile.id === accountId);
  if (index === -1) return;
  profiles[index] = updater(profiles[index]);
  saveProfiles(profiles);
  window.dispatchEvent(new Event("drishti:profile-updated"));
}

export function loadHistory(): SessionRecord[] {
  return getActiveProfile()?.history ?? [];
}

const HISTORY_CAP = 200;

export function saveSession(accountId: string, record: SessionRecord) {
  updateProfile(accountId, profile => ({
    ...profile,
    history: [record, ...profile.history.filter(item => item.id !== record.id)].slice(0, HISTORY_CAP),
    pendingSessions: { ...profile.pendingSessions, [record.id]: record },
  }));
}

export function saveSessionNote(accountId: string, id: string, note: string) {
  updateProfile(accountId, profile => {
    const record = profile.pendingSessions?.[id] ?? profile.history.find(item => item.id === id);
    if (!record) return profile;
    const updated = { ...record, note };
    return {
      ...profile,
      history: profile.history.map(item => item.id === id ? updated : item),
      pendingSessions: { ...profile.pendingSessions, [id]: updated },
    };
  });
}

export function toLocalDateKey(dateString: string) {
  const date = new Date(dateString);
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftDateKey(base: Date, days: number) {
  const date = new Date(base);
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getCurrentStreak(records: SessionRecord[] = loadHistory()) {
  if (records.length === 0) return 0;

  const uniqueDays = Array.from(
    new Set(records.map((record) => toLocalDateKey(record.date)))
  ).sort((a, b) => (a < b ? 1 : -1));

  const todayKey = shiftDateKey(new Date(), 0);
  const yesterdayKey = shiftDateKey(new Date(), -1);

  let anchor: string | null = null;

  if (uniqueDays.includes(todayKey)) {
    anchor = todayKey;
  } else if (uniqueDays.includes(yesterdayKey)) {
    anchor = yesterdayKey;
  }

  if (!anchor) return 0;

  let streak = 0;
  const cursor = new Date(`${anchor}T12:00`); // noon, local: a bare date means UTC midnight

  while (true) {
    const year = cursor.getFullYear();
    const month = `${cursor.getMonth() + 1}`.padStart(2, "0");
    const day = `${cursor.getDate()}`.padStart(2, "0");
    const key = `${year}-${month}-${day}`;

    if (!uniqueDays.includes(key)) {
      break;
    }

    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

export function getFlexibleStreak(records: SessionRecord[] = loadHistory()) {
  if (records.length === 0) return 0;

  const uniqueDays = Array.from(
    new Set(records.map((record) => toLocalDateKey(record.date)))
  ).sort((a, b) => (a < b ? 1 : -1));

  const todayKey = shiftDateKey(new Date(), 0);
  const yesterdayKey = shiftDateKey(new Date(), -1);
  const twoDaysAgoKey = shiftDateKey(new Date(), -2);

  let anchor: string | null = null;

  if (uniqueDays.includes(todayKey)) {
    anchor = todayKey;
  } else if (uniqueDays.includes(yesterdayKey)) {
    anchor = yesterdayKey;
  } else if (uniqueDays.includes(twoDaysAgoKey)) {
    anchor = twoDaysAgoKey;
  }

  if (!anchor) return 0;

  let streak = 0;
  let missesUsed = 0;
  const cursor = new Date(`${anchor}T12:00`); // noon, local: a bare date means UTC midnight

  while (true) {
    const key = shiftDateKey(cursor, 0);

    if (uniqueDays.includes(key)) {
      streak += 1;
    } else if (missesUsed < 1) {
      missesUsed += 1;
    } else {
      break;
    }

    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

export function getWeeklyCompletion(
  records: SessionRecord[] = loadHistory()
): boolean[] {
  const uniqueDays = new Set(records.map((record) => toLocalDateKey(record.date)));
  const now = new Date();

  const currentDay = now.getDay(); // 0 Sun ... 6 Sat
  const mondayOffset = currentDay === 0 ? -6 : 1 - currentDay;

  const monday = new Date(now);
  monday.setDate(now.getDate() + mondayOffset);

  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    const key = shiftDateKey(day, 0);
    return uniqueDays.has(key);
  });
}

// ---------------------------------------------------------------------------
// Uploads always use the account that queued the record. Supabase RLS also
// checks ownership, including when an account changes during a request.
async function uploadSession(accountId: string, record: SessionRecord) {
  const row = {
    id: record.id,
    user_id: accountId,
    date: record.date,
    duration_min: record.durationMin,
    feeling: record.feeling || null,
    blink_count: record.blinkCount ?? null,
    longest_gaze_sec: record.longestGazeSec ?? null,
    total_stillness_sec: record.totalStillnessSec ?? null,
    avg_drift: record.avgDrift ?? null,
    avg_recovery: record.avgRecovery ?? null,
    blink_rate_during_gaze: record.blinkRateDuringGaze ?? null,
    gaze_stability_samples: record.gazeStabilitySamples ?? null,
    note: record.note ?? null,
    new_milestones: record.newMilestones ?? null,
  };

  const { error } = await supabase.from("sessions").upsert(row, { onConflict: "id" });
  if (error) throw error;
}

// The list stays light. The progress drawer requests the latest gaze trace separately.
async function loadHistoryRemote(accountId: string): Promise<SessionRecord[]> {
  const { data, error } = await supabase
    .from("sessions")
    .select(
      "id, date, duration_min, feeling, blink_count, avg_drift, avg_recovery, longest_gaze_sec, total_stillness_sec, blink_rate_during_gaze, note, new_milestones"
    )
    .eq("user_id", accountId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_CAP);

  if (error) throw error;

  return (data ?? []).map((row) => ({
    id: row.id as string,
    date: row.date as string,
    durationMin: row.duration_min as number,
    feeling: (row.feeling ?? "") as SessionFeeling,
    blinkCount: row.blink_count ?? undefined,
    avgDrift: row.avg_drift ?? undefined,
    avgRecovery: row.avg_recovery ?? undefined,
    longestGazeSec: row.longest_gaze_sec ?? undefined,
    totalStillnessSec: row.total_stillness_sec ?? undefined,
    blinkRateDuringGaze: row.blink_rate_during_gaze ?? undefined,
    note: row.note ?? undefined,
    newMilestones: row.new_milestones ?? undefined,
  }));
}

// Fetch the latest chart only when someone opens their progress drawer.
export async function loadLatestGazeChart(accountId: string, signal: AbortSignal) {
  const { data: { user } } = await supabase.auth.getUser();
  if (user?.id !== accountId || activeAccountId !== accountId || signal.aborted) return null;

  const { data, error } = await supabase
    .from("sessions")
    .select("date, gaze_stability_samples")
    .eq("user_id", accountId)
    .not("gaze_stability_samples", "is", null)
    .neq("gaze_stability_samples", "{}")
    .or("longest_gaze_sec.gt.0,blink_rate_during_gaze.gt.0,gaze_stability_samples.cs.{1}")
    .order("date", { ascending: false })
    .limit(1)
    .abortSignal(signal)
    .maybeSingle();

  if (signal.aborted) return null;
  if (error) throw error;
  if (!data?.gaze_stability_samples?.length) return null;
  return { date: data.date as string, gazeStabilitySamples: data.gaze_stability_samples as number[] };
}

// ---------------------------------------------------------------------------
// Serialize uploads and merges per account, so a refresh cannot overwrite a
// pending edit. Failed rows stay in the browser queue for the next retry.
const syncs = new Map<string, Promise<void>>();

export function syncHistory(accountId: string): Promise<void> {
  const previous = syncs.get(accountId) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(() => syncAccount(accountId));
  syncs.set(accountId, next);
  void next.finally(() => {
    if (syncs.get(accountId) === next) syncs.delete(accountId);
  }).catch(() => {});
  return next;
}

async function syncAccount(accountId: string) {
  if (activeAccountId !== accountId) return;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (user?.id !== accountId || activeAccountId !== accountId) return;

  let failure: unknown;
  for (const record of Object.values(getProfile(accountId)?.pendingSessions ?? {})) {
    if (activeAccountId !== accountId) return;
    try {
      await uploadSession(accountId, record);
    } catch (error) {
      // Keep it queued, but don't let one bad row block every later sit.
      failure = error;
      continue;
    }
    updateProfile(accountId, profile => {
      const pendingSessions = { ...profile.pendingSessions };
      // A note may have been added while the original record was uploading.
      if (JSON.stringify(pendingSessions[record.id]) === JSON.stringify(record)) {
        delete pendingSessions[record.id];
      }
      return { ...profile, pendingSessions };
    });
  }

  if (activeAccountId !== accountId) return;
  const remote = await loadHistoryRemote(accountId);
  updateProfile(accountId, profile => {
    const byId = new Map(profile.history.map(record => [record.id, record]));
    for (const record of remote) {
      if (!profile.pendingSessions?.[record.id]) {
        byId.set(record.id, { ...byId.get(record.id), ...record });
      }
    }
    return {
      ...profile,
      history: [...byId.values()]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, HISTORY_CAP),
    };
  });
  if (failure) throw failure;
}

/** Different days practiced, without an upper limit. */
export function getPracticeDays(records: SessionRecord[] = loadHistory()) {
  return new Set(records.map((record) => toLocalDateKey(record.date))).size;
}

export function getMandalaDay(records: SessionRecord[] = loadHistory()) {
  return Math.min(getPracticeDays(records), 48);
}
