export function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Something went wrong while loading that skin.";
}

/** "https://example.com/skins/steve.png?v=2" -> "steve.png" */
export function shortName(url: string): string {
  try {
    const parsed = new URL(url, window.location.href);
    const last = parsed.pathname.split("/").filter(Boolean).pop();
    return last ? decodeURIComponent(last) : parsed.hostname;
  } catch {
    return url;
  }
}

export function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatCountdown(target: number, now: number): string {
  const seconds = Math.max(0, Math.round((target - now) / 1000));
  if (seconds >= 3600) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.round((seconds % 3600) / 60);
    return `${hours}h ${minutes}m`;
  }
  if (seconds >= 60) {
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m ${seconds % 60}s`;
  }
  return `${seconds}s`;
}

/** Absolute URL for one of the bundled sample skins. */
export function sampleUrl(name: string): string {
  return new URL(`skins/${name}.png`, document.baseURI).href;
}
