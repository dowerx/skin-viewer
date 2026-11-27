import { useCallback, useEffect, useRef, useState } from "react";
import type { Viewer } from "../viewer/Viewer";
import type { NormalizedSkin } from "../skin/normalize";
import { normalizeSkin } from "../skin/normalize";
import { skinImageFromFile, fetchSkin, withCacheBust } from "../skin/skinTexture";
import { messageOf, shortName, sampleUrl } from "./format";

export type SampleName = "steve" | "alex";

export interface SkinInfo {
  name: string;
  width: number;
  height: number;
  scale: number;
  legacy: boolean;
  modelType: NormalizedSkin["modelType"];
  opaqueFixed: boolean;
  isUrl: boolean;
}

export interface ReloadState {
  lastAt: number | null;
  nextAt: number | null;
  error: string | null;
}

interface UseSkinLoadingOptions {
  viewer: Viewer | null;
  autoReload: boolean;
  reloadInterval: number;
  onUrlLoaded: (url: string) => void;
}

function isSignedUrl(url: string): boolean {
  try {
    const parsed = new URL(url, window.location.href);
    const markers = ["x-amz-signature", "x-goog-signature", "sig", "signature", "token", "expires"];
    return markers.some((marker) => parsed.searchParams.has(marker));
  } catch {
    return false;
  }
}

export function useSkinLoading({ viewer, autoReload, reloadInterval, onUrlLoaded }: UseSkinLoadingOptions) {
  const [skin, setSkin] = useState<SkinInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState<ReloadState>({ lastAt: null, nextAt: null, error: null });
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const viewerRef = useRef<Viewer | null>(viewer);
  const activeUrlRef = useRef<string | null>(activeUrl);
  const hashRef = useRef<number | null>(null);
  const lastSkinRef = useRef<{ normalized: NormalizedSkin; name: string } | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    viewerRef.current = viewer;
  }, [viewer]);

  useEffect(() => {
    activeUrlRef.current = activeUrl;
  }, [activeUrl]);

  const apply = useCallback((normalized: NormalizedSkin, name: string, isUrl: boolean) => {
    const v = viewerRef.current;
    if (!v) return false;
    v.setSkin(normalized);
    lastSkinRef.current = { normalized, name };
    setSkin({
      name,
      width: normalized.image.width,
      height: normalized.image.height,
      scale: normalized.scale,
      legacy: normalized.legacy,
      modelType: normalized.modelType,
      opaqueFixed: normalized.opaqueFixed,
      isUrl,
    });
    setError(null);
    return true;
  }, []);

  // Restore the current skin onto a freshly created viewer (StrictMode, model rebuild, …).
  useEffect(() => {
    if (!viewer) return;
    if (lastSkinRef.current) {
      viewer.setSkin(lastSkinRef.current.normalized);
      return;
    }
    if (startedRef.current) return;
    startedRef.current = true;
    void loadSample("steve");
  }, [viewer]);

  const loadSample = useCallback(
    async (name: SampleName) => {
      try {
        const { image } = await fetchSkin(sampleUrl(name));
        const normalized = normalizeSkin(image);
        apply(normalized, `Sample: ${name}`, false);
        hashRef.current = null;
        setActiveUrl(null);
        setReload({ lastAt: null, nextAt: null, error: null });
      } catch (e) {
        setError(messageOf(e));
      }
    },
    [apply],
  );

  const loadPlayer = useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) {
        setError("Enter a player name first.");
        return;
      }
      const url = `https://minotar.net/skin/${encodeURIComponent(trimmed)}`;
      try {
        const fetched = await fetchSkin(url);
        const normalized = normalizeSkin(fetched.image);
        apply(normalized, `Player: ${trimmed}`, true);
        hashRef.current = fetched.hash;
        setActiveUrl(url);
        setReload({ lastAt: Date.now(), error: null, nextAt: null });
        onUrlLoaded(url);
      } catch (e) {
        setError(messageOf(e));
      }
    },
    [apply, onUrlLoaded],
  );

  const loadFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        setError("That file isn't an image. Drop a PNG, JPEG or WebP skin.");
        return;
      }
      try {
        const image = await skinImageFromFile(file);
        const normalized = normalizeSkin(image);
        apply(normalized, file.name || "Pasted image", false);
        hashRef.current = null;
        setActiveUrl(null);
        setReload({ lastAt: null, nextAt: null, error: null });
      } catch (e) {
        setError(messageOf(e));
      }
    },
    [apply],
  );

  const loadUrl = useCallback(
    async (url: string) => {
      const trimmed = url.trim();
      if (!trimmed) {
        setError("Enter a skin URL first.");
        return;
      }
      try {
        const fetched = await fetchSkin(trimmed);
        const normalized = normalizeSkin(fetched.image);
        apply(normalized, shortName(trimmed), true);
        hashRef.current = fetched.hash;
        setActiveUrl(trimmed);
        setReload({ lastAt: Date.now(), nextAt: null, error: null });
        onUrlLoaded(trimmed);
      } catch (e) {
        setError(messageOf(e));
      }
    },
    [apply, onUrlLoaded],
  );

  const refresh = useCallback(async () => {
    const url = activeUrlRef.current;
    if (!url) return;
    try {
      const target = isSignedUrl(url) ? url : withCacheBust(url, Date.now());
      const { image, hash } = await fetchSkin(target);
      setReload((state) => ({ ...state, lastAt: Date.now(), error: null }));
      if (hash !== hashRef.current) {
        hashRef.current = hash;
        const normalized = normalizeSkin(image);
        apply(normalized, shortName(url), true);
      }
    } catch (e) {
      setReload((state) => ({ ...state, error: messageOf(e) }));
    }
  }, [apply]);

  // Auto-reload scheduling.
  useEffect(() => {
    if (!autoReload || !activeUrl) {
      setReload((state) => ({ ...state, nextAt: null }));
      return;
    }
    const intervalMs = Math.max(1, Math.min(86400, reloadInterval)) * 1000;
    let cancelled = false;
    let busy = false;
    let next = Date.now() + intervalMs;
    setReload((state) => ({ ...state, nextAt: next }));

    const run = async () => {
      if (busy || cancelled) return;
      busy = true;
      await refresh();
      busy = false;
      next = Date.now() + intervalMs;
      if (!cancelled) setReload((state) => ({ ...state, nextAt: next }));
    };

    const timer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (Date.now() >= next) void run();
    }, 500);

    const onVisibility = () => {
      if (document.visibilityState === "visible" && Date.now() >= next) void run();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [autoReload, reloadInterval, activeUrl, refresh]);

  // Ticks the countdown in the UI.
  useEffect(() => {
    if (!autoReload || !activeUrl) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [autoReload, activeUrl]);

  return {
    skin,
    error,
    setError,
    loadFile,
    loadUrl,
    loadSample,
    loadPlayer,
    reload,
    reloadNow: refresh,
    activeUrl,
    now,
  };
}
