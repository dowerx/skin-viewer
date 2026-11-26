import { useEffect } from "react";

const MOUSE: [string, string][] = [
  ["MMB drag", "Orbit"],
  ["Shift + MMB drag", "Pan"],
  ["Ctrl + MMB drag (vertical)", "Zoom"],
  ["Wheel", "Zoom at cursor"],
  ["Alt + LMB drag", "Orbit (3-button emulation)"],
  ["Shift + Alt + LMB", "Pan"],
  ["Ctrl + Alt + LMB", "Zoom"],
  ["1 finger drag", "Orbit (touch)"],
  ["2 finger drag", "Pan"],
  ["Pinch", "Zoom"],
];

const KEYS: [string, string][] = [
  ["Numpad 1 / 3 / 7", "Front / Right / Top"],
  ["Ctrl + Numpad 1 / 3 / 7", "Back / Left / Bottom"],
  ["Numpad 9", "Opposite view"],
  ["Numpad 5", "Toggle perspective ⇄ orthographic"],
  ["Numpad 2 / 8", "Orbit down / up 15°"],
  ["Numpad 4 / 6", "Orbit left / right 15°"],
  ["Ctrl + Numpad 2 / 4 / 6 / 8", "Pan"],
  ["Numpad . or Home", "Frame model"],
  ["?", "Toggle this help"],
  ["Esc", "Close this help"],
];

export function ShortcutsHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="help-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="help-card" onClick={(event) => event.stopPropagation()}>
        <header className="help-header">
          <h2>Shortcuts</h2>
          <button type="button" className="help-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="help-columns">
          <div>
            <h3>Mouse</h3>
            <dl>
              {MOUSE.map(([key, action]) => (
                <div key={key} className="help-row">
                  <dt>{key}</dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h3>Keyboard</h3>
            <dl>
              {KEYS.map(([key, action]) => (
                <div key={key} className="help-row">
                  <dt>{key}</dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <p className="help-note">
          Numpad keys work with NumLock on or off. Shortcuts are disabled while typing in a field.
        </p>
      </div>
    </div>
  );
}
