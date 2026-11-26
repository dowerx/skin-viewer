import type { Projection } from "../viewer/CameraRig";
import type { Settings } from "./settings";
import type { ViewName } from "../viewer/viewPresets";
import { VIEW_LABELS } from "../viewer/viewPresets";
import { Segmented, Section, Row, Button } from "./controls";

export function ViewSection({
  patch,
  projection,
  setProjection,
  onSetView,
  onFrame,
  onToggleHelp,
}: {
  patch: (patch: Partial<Settings>) => void;
  projection: Projection;
  setProjection: (projection: Projection) => void;
  onSetView: (view: ViewName) => void;
  onFrame: () => void;
  onToggleHelp: () => void;
}) {
  const viewNames: ViewName[] = ["front", "back", "left", "right", "top", "bottom", "iso"];

  return (
    <Section title="View">
      <Row label="Projection">
        <Segmented
          value={projection}
          options={[
            ["perspective", "Persp"],
            ["orthographic", "Ortho"],
          ]}
          onChange={(value) => {
            setProjection(value);
            patch({ projection: value });
          }}
        />
      </Row>
      <div className="view-grid">
        {viewNames.map((name) => (
          <button
            key={name}
            type="button"
            className="view-button"
            onClick={() => onSetView(name)}
          >
            {VIEW_LABELS[name]}
          </button>
        ))}
      </div>
      <div className="row row--buttons">
        <Button onClick={onFrame}>Frame</Button>
        <Button onClick={onToggleHelp}>Shortcuts</Button>
      </div>
    </Section>
  );
}
