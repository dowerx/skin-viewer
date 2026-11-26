import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SetStateAction,
} from "react";
import { Viewer } from "../viewer/Viewer";
import type { ModelType } from "../skin/types";
import type { Projection } from "../viewer/CameraRig";

export interface ViewerContextValue {
  containerRef: React.RefObject<HTMLDivElement | null>;
  viewer: Viewer | null;
  detectedModelType: ModelType;
  projection: Projection;
  setProjection: (projection: Projection) => void;
  helpOpen: boolean;
  setHelpOpen: (value: SetStateAction<boolean>) => void;
}

const ViewerContext = createContext<ViewerContextValue | null>(null);

export function useViewer(): ViewerContextValue {
  const value = useContext(ViewerContext);
  if (!value) throw new Error("useViewer must be used inside <ViewerProvider>");
  return value;
}

export function ViewerProvider({ children }: { children: ReactNode }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [detectedModelType, setDetectedModelType] = useState<ModelType>("classic");
  const [projection, setProjection] = useState<Projection>("perspective");
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    console.log("[ViewerProvider] effect, container =", container);
    if (!container) return;
    const instance = new Viewer(container, {
      onToggleHelp: () => setHelpOpen((open) => !open),
      onProjectionChange: setProjection,
      onModelTypeChange: setDetectedModelType,
    });
    setViewer(instance);
    return () => {
      instance.dispose();
      setViewer(null);
    };
  }, []);

  const value = useMemo<ViewerContextValue>(
    () => ({
      containerRef,
      viewer,
      detectedModelType,
      projection,
      setProjection: (p) => viewer?.setProjection(p),
      helpOpen,
      setHelpOpen,
    }),
    [viewer, detectedModelType, projection, helpOpen],
  );

  return (
    <ViewerContext.Provider value={value}>
      <div className="viewport" ref={containerRef} />
      {children}
    </ViewerContext.Provider>
  );
}
