import { useState } from "react";
import type { Settings } from "./settings";
import type { ModelType } from "../skin/types";
import { ModelSection } from "./ModelSection";
import { LayerSection } from "./LayerSection";
import { ArmorSection } from "./ArmorSection";
import { ViewSection } from "./ViewSection";
import { SkinSource } from "./SkinSource";
import type { SkinInfo, ReloadState } from "./useSkinLoading";
import type { SampleName } from "./useSkinLoading";
import type { ViewName } from "../viewer/viewPresets";

export function Panel({
  settings,
  patch,
  detectedModelType,
  skin,
  error,
  urlDraft,
  setUrlDraft,
  onLoadFile,
  onLoadUrl,
  onLoadSample,
  onLoadPlayer,
  onReloadNow,
  reload,
  activeUrl,
  now,
  projection,
  setProjection,
  onSetView,
  onFrame,
  onToggleHelp,
}: {
  settings: Settings;
  patch: (patch: Partial<Settings>) => void;
  detectedModelType: ModelType;
  skin: SkinInfo | null;
  error: string | null;
  urlDraft: string;
  setUrlDraft: (value: string) => void;
  onLoadFile: (file: File) => void;
  onLoadUrl: (url: string) => void;
  onLoadSample: (name: SampleName) => void;
  onLoadPlayer: (name: string) => void;
  onReloadNow: () => void;
  reload: ReloadState;
  activeUrl: string | null;
  now: number;
  projection: "perspective" | "orthographic";
  setProjection: (projection: "perspective" | "orthographic") => void;
  onSetView: (view: ViewName) => void;
  onFrame: () => void;
  onToggleHelp: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside className={`panel${collapsed ? " panel--collapsed" : ""}`}>
      <header className="panel-header">
        <div className="panel-title">
          <span className="panel-title-mark">skin-maker</span>
          <span className="panel-title-sub">Minecraft skin viewer</span>
        </div>
        <button
          type="button"
          className="panel-collapse"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? "Expand panel" : "Collapse panel"}
        >
          {collapsed ? "▸" : "▾"}
        </button>
      </header>
      {!collapsed ? (
        <div className="panel-body">
          <ModelSection settings={settings} patch={patch} detectedModelType={detectedModelType} />
          <LayerSection settings={settings} patch={patch} />
          <ArmorSection settings={settings} patch={patch} />
          <ViewSection
            patch={patch}
            projection={projection}
            setProjection={setProjection}
            onSetView={onSetView}
            onFrame={onFrame}
            onToggleHelp={onToggleHelp}
          />
          <SkinSource
            settings={settings}
            patch={patch}
            urlDraft={urlDraft}
            setUrlDraft={setUrlDraft}
            onLoadFile={onLoadFile}
            onLoadUrl={onLoadUrl}
            onLoadSample={onLoadSample}
            onLoadPlayer={onLoadPlayer}
            onReloadNow={onReloadNow}
            skin={skin}
            error={error}
            reload={reload}
            activeUrl={activeUrl}
            now={now}
          />
        </div>
      ) : null}
    </aside>
  );
}
