import type { SkinInfo } from "./useSkinLoading";

export function StatusBar({
  skin,
  error,
  onDismissError,
}: {
  skin: SkinInfo | null;
  error: string | null;
  onDismissError: () => void;
}) {
  return (
    <div className="status-bar" role="status">
      {error ? (
        <div className="status-bar-error">
          <span>{error}</span>
          <button type="button" onClick={onDismissError} aria-label="Dismiss">
            ×
          </button>
        </div>
      ) : skin ? (
        <div className="status-bar-info">
          <strong>{skin.name}</strong>
          <span>{skin.width}×{skin.height}</span>
          <span>scale {skin.scale}×</span>
          <span>{skin.modelType}</span>
          {skin.legacy ? <span>legacy</span> : null}
          {skin.opaqueFixed ? <span>opaque fixed</span> : null}
        </div>
      ) : (
        <div className="status-bar-info">
          <span>Drop a skin to begin.</span>
        </div>
      )}
    </div>
  );
}
