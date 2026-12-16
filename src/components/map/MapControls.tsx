import { LocateFixed, Minus, Plus } from 'lucide-react';

interface MapControlsProps {
  isDrawerOpen: boolean;
  recenterLabel: string;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onRecenter: () => void;
}

export function MapControls({
  isDrawerOpen,
  recenterLabel,
  onZoomIn,
  onZoomOut,
  onRecenter,
}: MapControlsProps) {
  return (
    <div
      className={`bento-surface fixed bottom-12 sm:bottom-10 z-10 flex flex-col overflow-hidden rounded-xl transition-all duration-300 ${
        isDrawerOpen ? 'right-3 sm:right-4 lg:right-[440px]' : 'right-3 sm:right-4'
      }`}
    >
      <button
        id="map-zoom-in"
        type="button"
        onClick={onZoomIn}
        title="Zoom in"
        className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center text-slate-700 hover:bg-slate-100/90 active:bg-slate-200/70 transition-colors cursor-pointer"
      >
        <Plus className="h-4 w-4" />
      </button>
      <div className="h-px bg-slate-200/80" />
      <button
        id="map-zoom-out"
        type="button"
        onClick={onZoomOut}
        title="Zoom out"
        className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center text-slate-700 hover:bg-slate-100/90 active:bg-slate-200/70 transition-colors cursor-pointer"
      >
        <Minus className="h-4 w-4" />
      </button>
      <div className="h-px bg-slate-200/80" />
      <button
        id="map-recenter"
        type="button"
        onClick={onRecenter}
        title={`Recenter on ${recenterLabel}`}
        className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center text-slate-700 hover:bg-slate-100/90 active:bg-slate-200/70 transition-colors cursor-pointer"
      >
        <LocateFixed className="h-4 w-4" />
      </button>
    </div>
  );
}
