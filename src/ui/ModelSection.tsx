import type { Settings } from "./settings";
import type { AnimationName } from "../skin/SkinModel";
import { Toggle, Segmented, Section, Row } from "./controls";

export function ModelSection({
  settings,
  patch,
  detectedModelType,
}: {
  settings: Settings;
  patch: (patch: Partial<Settings>) => void;
  detectedModelType: string;
}) {
  return (
    <Section title="Model">
      <Row label="Type" hint={`detected: ${detectedModelType}`}>
        <Segmented
          value={settings.model}
          options={[
            ["auto", "Auto"],
            ["classic", "Classic"],
            ["slim", "Slim"],
          ]}
          onChange={(value) => patch({ model: value })}
        />
      </Row>
      <Row label="Shading">
        <Segmented
          value={settings.shading}
          options={[
            ["flat", "Flat"],
            ["shaded", "Shaded"],
          ]}
          onChange={(value) => patch({ shading: value })}
        />
      </Row>
      <Row label="Background">
        <div className="background-control">
          <input
            type="color"
            value={settings.background}
            disabled={settings.transparent}
            onChange={(e) => patch({ background: e.target.value })}
            aria-label="Background colour"
          />
          <Toggle
            checked={settings.transparent}
            onChange={(value) => patch({ transparent: value })}
            label="Transparent"
          />
        </div>
      </Row>
      <Row label="Floor grid">
        <Toggle checked={settings.grid} onChange={(value) => patch({ grid: value })} />
      </Row>
      <Row label="LMB orbits">
        <Toggle checked={settings.lmbOrbit} onChange={(value) => patch({ lmbOrbit: value })} />
      </Row>
      <Row label="Animation">
        <Segmented
          value={settings.animation}
          options={[
            ["idle", "Idle"],
            ["sneak", "Sneak"],
            ["swim", "Swim"],
            ["run", "Run"],
            ["punch", "Punch"],
          ]}
          onChange={(value) => patch({ animation: value as AnimationName })}
        />
      </Row>
    </Section>
  );
}
