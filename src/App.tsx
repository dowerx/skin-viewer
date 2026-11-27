import { useCallback, useEffect, useRef, useState } from "react";
import { useViewer } from "./ui/ViewerContext";
import { useSkinLoading } from "./ui/useSkinLoading";
import { loadSettings, saveSettings, type Settings } from "./ui/settings";
import { Panel } from "./ui/Panel";
import { StatusBar } from "./ui/StatusBar";
import { ShortcutsHelp } from "./ui/ShortcutsHelp";
import { ViewerProvider } from "./ui/ViewerContext";
import type { ViewName } from "./viewer/viewPresets";
import "./ui/styles.css";

function useSettings() {
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [urlDraft, setUrlDraft] = useState(settings.lastUrl);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const patch = useCallback((partial: Partial<Settings>) => {
    setSettings((current) => ({ ...current, ...partial }));
  }, []);

  return { settings, setSettings, patch, urlDraft, setUrlDraft };
}

function Workspace() {
  const { viewer, detectedModelType, projection, setProjection, helpOpen, setHelpOpen } = useViewer();
  const { settings, patch, urlDraft, setUrlDraft } = useSettings();

  const onUrlLoaded = useCallback((url: string) => patch({ lastUrl: url }), [patch]);

  const skinLoading = useSkinLoading({
    viewer,
    autoReload: settings.autoReload,
    reloadInterval: settings.reloadInterval,
    onUrlLoaded,
  });

  // Keep the URL draft in sync when a new URL is loaded from elsewhere.
  useEffect(() => {
    setUrlDraft(settings.lastUrl);
  }, [settings.lastUrl, setUrlDraft]);

  // Apply settings to the viewer whenever they (or the viewer) change.
  useEffect(() => {
    if (!viewer) return;
    viewer.setShading(settings.shading);
    viewer.setModelPreference(settings.model);
    viewer.setAnimation(settings.animation);
    viewer.setArmor("helmet", settings.armor.helmet);
    viewer.setArmor("chestplate", settings.armor.chestplate);
    viewer.setArmor("leggings", settings.armor.leggings);
    viewer.setArmor("boots", settings.armor.boots);
    viewer.setLeatherColor(settings.leatherColor);
    viewer.setProjection(settings.projection);
    viewer.setBackground(settings.transparent ? "transparent" : settings.background);
    viewer.setGrid(settings.grid);
    viewer.setLmbOrbit(settings.lmbOrbit);
    viewer.setBaseVisible(settings.base);
    for (const name of Object.keys(settings.layers) as Array<keyof typeof settings.layers>) {
      viewer.setLayer(name, settings.layers[name]);
    }
  }, [viewer, settings]);

  // Sync viewer-driven projection changes back into settings (numpad 5, etc.).
  useEffect(() => {
    if (projection !== settings.projection) patch({ projection });
  }, [projection, settings.projection, patch]);

  // Window-level drag & drop.
  const dragCounter = useRef(0);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const onDragEnter = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      dragCounter.current += 1;
      setDragging(true);
    };
    const onDragOver = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    };
    const onDragLeave = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      dragCounter.current = Math.max(0, dragCounter.current - 1);
      if (dragCounter.current === 0) setDragging(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      dragCounter.current = 0;
      setDragging(false);
      const files = Array.from(event.dataTransfer.files ?? []);
      if (files.length === 0) return;
      if (files.length > 1) {
        skinLoading.setError("Drop one skin image at a time.");
        return;
      }
      void skinLoading.loadFile(files[0]);
    };
    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [skinLoading]);

  // Clipboard paste.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const items = Array.from(event.clipboardData?.items ?? []);
      const imageItem = items.find((item) => item.type.startsWith("image/"));
      if (!imageItem) return;
      const file = imageItem.getAsFile();
      if (!file) return;
      event.preventDefault();
      void skinLoading.loadFile(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [skinLoading]);

  const onSetView = useCallback(
    (view: ViewName) => {
      viewer?.setView(view);
    },
    [viewer],
  );

  const onFrame = useCallback(() => viewer?.frame(), [viewer]);
  const onToggleHelp = useCallback(() => setHelpOpen((value) => !value), [setHelpOpen]);

  return (
    <div className="app-shell">
      <div className={`drop-overlay${dragging ? " drop-overlay--visible" : ""}`}>
        <div className="drop-overlay-card">Drop a skin image to load it</div>
      </div>

      <Panel
        settings={settings}
        patch={patch}
        detectedModelType={detectedModelType}
        skin={skinLoading.skin}
        error={skinLoading.error}
        urlDraft={urlDraft}
        setUrlDraft={setUrlDraft}
        onLoadFile={skinLoading.loadFile}
        onLoadUrl={skinLoading.loadUrl}
        onLoadSample={skinLoading.loadSample}
        onLoadPlayer={skinLoading.loadPlayer}
        onReloadNow={skinLoading.reloadNow}
        reload={skinLoading.reload}
        activeUrl={skinLoading.activeUrl}
        now={skinLoading.now}
        projection={projection}
        setProjection={setProjection}
        onSetView={onSetView}
        onFrame={onFrame}
        onToggleHelp={onToggleHelp}
      />

      <StatusBar
        skin={skinLoading.skin}
        error={skinLoading.error}
        onDismissError={() => skinLoading.setError(null)}
      />

      <ShortcutsHelp open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <ViewerProvider>
      <Workspace />
    </ViewerProvider>
  );
}
