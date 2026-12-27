import fireAmbience from "../assets/sounds/fire-ambience.mp3";
import introAmbient from "../assets/sounds/intro-ambient.mp3";
import bell from "../assets/sounds/bell.mp3";
import { ROUND_VIDEOS } from "./flameVideos";

/**
 * Stores the session's sound and video for offline use. Players ask for media in
 * pieces, and only whole files can be stored, so fetch each one whole, once.
 * Done when a session opens rather than on install, so someone reading the
 * landing page doesn't download 20 MB.
 */
export async function keepMediaOffline() {
  if (!navigator.serviceWorker?.controller) return;
  for (const url of [bell, introAmbient, ...ROUND_VIDEOS, fireAmbience]) {
    try {
      if (await caches.match(url)) continue;
      await (await fetch(url)).blob();
    } catch {
      return; // Offline or out of space; try again next session.
    }
  }
}
