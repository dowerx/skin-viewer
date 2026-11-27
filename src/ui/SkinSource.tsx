import { useRef, useState } from "react";
import type { Settings } from "./settings";
import type { ReloadState, SampleName } from "./useSkinLoading";
import type { SkinInfo } from "./useSkinLoading";
import { Button, Section, Row, Toggle, NumberField } from "./controls";
import { formatClock, formatCountdown } from "./format";

export function SkinSource({
  settings,
  patch,
  urlDraft,
  setUrlDraft,
  onLoadFile,
  onLoadUrl,
  onLoadSample,
  onLoadPlayer,
  onReloadNow,
  skin,
  error,
  reload,
  activeUrl,
  now,
}: {
  settings: Settings;
  patch: (patch: Partial<Settings>) => void;
  urlDraft: string;
  setUrlDraft: (value: string) => void;
  onLoadFile: (file: File) => void;
  onLoadUrl: (url: string) => void;
  onLoadSample: (name: SampleName) => void;
  onLoadPlayer: (name: string) => void;
  onReloadNow: () => void;
  skin: SkinInfo | null;
  error: string | null;
  reload: ReloadState;
  activeUrl: string | null;
  now: number;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [playerName, setPlayerName] = useState("");

  const samples: { name: SampleName; label: string }[] = [
    { name: "steve", label: "Steve" },
    { name: "alex", label: "Alex" },
  ];

  const submitUrl = (event?: React.FormEvent) => {
    event?.preventDefault();
    onLoadUrl(urlDraft);
  };

  return (
    <Section title="Skin source">
      <div
        className={`drop-zone${dragOver ? " drop-zone--over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) onLoadFile(file);
        }}
      >
        <p>Drop an image anywhere, or</p>
        <Button variant="primary" onClick={() => fileInput.current?.click()}>
          Choose file…
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onLoadFile(file);
            e.target.value = "";
          }}
        />
      </div>

      <div className="sample-row">
        <span className="row-hint">Samples:</span>
        {samples.map((sample) => (
          <button
            key={sample.name}
            type="button"
            className="sample-button"
            onClick={() => onLoadSample(sample.name)}
          >
            {sample.label}
          </button>
        ))}
      </div>

      <form
        className="url-form"
        onSubmit={(e) => {
          e.preventDefault();
          onLoadPlayer(playerName);
        }}
      >
        <input
          type="text"
          value={playerName}
          placeholder="Minecraft player name"
          onChange={(e) => setPlayerName(e.target.value)}
          aria-label="Minecraft player name"
        />
        <Button variant="primary" onClick={() => onLoadPlayer(playerName)}>
          Load player
        </Button>
      </form>

      <form className="url-form" onSubmit={submitUrl}>
        <input
          type="url"
          value={urlDraft}
          placeholder="https://…/skin.png"
          onChange={(e) => setUrlDraft(e.target.value)}
          aria-label="Skin URL"
        />
        <Button variant="primary" onClick={() => submitUrl()}>
          Load
        </Button>
      </form>

      <Row label="Auto-reload">
        <Toggle
          checked={settings.autoReload}
          onChange={(value) => patch({ autoReload: value })}
          disabled={!activeUrl}
        />
      </Row>
      <Row label="Interval">
        <NumberField
          value={settings.reloadInterval}
          min={1}
          max={86400}
          suffix="s"
          onChange={(e) => {
            const next = Number(e.target.value);
            if (Number.isFinite(next)) patch({ reloadInterval: next });
          }}
        />
      </Row>
      <div className="row row--buttons">
        <Button onClick={onReloadNow} disabled={!activeUrl}>
          Reload now
        </Button>
      </div>

      <div className="status-line">
        {error ? (
          <span className="status-error">{error}</span>
        ) : skin ? (
          <span>
            {skin.name} · {skin.width}×{skin.height} · {skin.modelType}
            {skin.legacy ? " · legacy" : ""}
            {skin.opaqueFixed ? " · opaque fixed" : ""}
          </span>
        ) : (
          <span>No skin loaded.</span>
        )}
      </div>

      {activeUrl ? (
        <div className="reload-status">
          {reload.error ? (
            <span className="status-error">{reload.error}</span>
          ) : settings.autoReload && reload.nextAt ? (
            <span>
              Last refreshed {reload.lastAt ? formatClock(reload.lastAt) : "—"} · next in{" "}
              {formatCountdown(reload.nextAt, now)}
            </span>
          ) : (
            <span>Auto-reload off. Toggle to follow this URL.</span>
          )}
        </div>
      ) : null}
    </Section>
  );
}
