const SFX_ENABLED_KEY = 'sfxEnabled';
const FAVORITE_AUDIO_SRC = '/sounds/4月7日.MP3';
let favoriteAudio = null;

export function isSfxEnabled() {
  const raw = localStorage.getItem(SFX_ENABLED_KEY);
  // default ON
  return raw === null ? true : raw === 'true';
}

export function setSfxEnabled(enabled) {
  localStorage.setItem(SFX_ENABLED_KEY, String(Boolean(enabled)));
}

export function playSoftDing() {
  // Random dish sound is intentionally disabled.
}

export function playHeartBubble() {
  if (!isSfxEnabled()) return;
  if (!favoriteAudio) {
    favoriteAudio = new Audio(FAVORITE_AUDIO_SRC);
    favoriteAudio.preload = 'auto';
  }
  favoriteAudio.currentTime = 0;
  favoriteAudio.play().catch(() => {});
}
