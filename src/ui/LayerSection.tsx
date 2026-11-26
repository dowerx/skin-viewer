import type { Settings } from "./settings";
import { LAYER_NAMES } from "./settings";
import { LAYER_LABELS } from "../skin/layout";
import type { LayerName } from "../skin/layout";
import { Toggle, Section, Row } from "./controls";

export function LayerSection({
  settings,
  patch,
}: {
  settings: Settings;
  patch: (patch: Partial<Settings>) => void;
}) {
  const allOverlays = LAYER_NAMES.every((name) => settings.layers[name]);

  const setLayer = (name: LayerName, value: boolean) => {
    patch({ layers: { ...settings.layers, [name]: value } });
  };

  const setAllOverlays = (value: boolean) => {
    const next = { ...settings.layers };
    for (const name of LAYER_NAMES) next[name] = value;
    patch({ layers: next });
  };

  return (
    <Section title="Layers">
      <Row label="Base layer">
        <Toggle checked={settings.base} onChange={(value) => patch({ base: value })} />
      </Row>
      <Row label="All overlays">
        <Toggle checked={allOverlays} onChange={setAllOverlays} />
      </Row>
      <div className="layer-list">
        {LAYER_NAMES.map((name) => (
          <Toggle
            key={name}
            checked={settings.layers[name]}
            onChange={(value) => setLayer(name, value)}
            label={LAYER_LABELS[name]}
          />
        ))}
      </div>
    </Section>
  );
}
