import { useEffect, useMemo, useRef, useState } from "react";
import { X, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";
import { toApiUrl } from "../lib/api";
import {
  detectionColor,
  isProductionDetection,
} from "../lib/detection-constants";

export type ViewerDetection = {
  condition_name: string;
  confidence: number;
  // Bounding-box (normalised) is carried through for metadata display but
  // is NOT used to synthesize any shape. Rendering happens only from
  // `points`.
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  // Segmentation polygon (normalised [x,y] pairs in image space).
  points?: Array<[number, number] | number[]>;
  mask_source?: string;
  detected_at?: string;
};

export type XrayViewerModalProps = {
  open: boolean;
  onClose: () => void;
  token: string;
  imageUrl: string;
  detections: ViewerDetection[];
  title?: string;
  summary?: string;
  generatedAt?: string;
  reportId?: number | string;
};

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;

type RenderablePolygon = {
  detection: ViewerDetection;
  index: number;
  color: string;
  pointsAttr: string;
};

/** Precompute all polygon "points" attribute strings ONCE per detection set
 *  + natural image size. Hover / selection toggles only re-render CSS, not
 *  geometry. This is the perf-critical path when many detections are
 *  present. */
function buildRenderablePolygons(
  detections: ViewerDetection[],
  naturalW: number,
  naturalH: number
): RenderablePolygon[] {
  const out: RenderablePolygon[] = [];
  detections.forEach((d, index) => {
    // Hard polygon gate: only real segmentation with >=3 valid vertices.
    // No rectangle / circle / ellipse fallback — by contract a detection
    // without a proper polygon is dropped silently with a console warning.
    if (!isProductionDetection(d)) {
      console.warn(
        "[XrayViewer] dropping detection that failed production predicate",
        { condition: d.condition_name, mask_source: d.mask_source }
      );
      return;
    }
    const pts = Array.isArray(d.points) ? d.points : [];
    const parts: string[] = [];
    for (const p of pts) {
      if (!Array.isArray(p) || p.length < 2) continue;
      const px = Number(p[0]) * naturalW;
      const py = Number(p[1]) * naturalH;
      if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
      parts.push(`${px.toFixed(2)},${py.toFixed(2)}`);
    }
    if (parts.length < 3) {
      console.warn(
        "[XrayViewer] dropping polygon with fewer than 3 valid vertices",
        { condition: d.condition_name }
      );
      return;
    }
    out.push({
      detection: d,
      index,
      color: detectionColor(d.condition_name),
      pointsAttr: parts.join(" "),
    });
  });
  return out;
}

export function XrayViewerModal({
  open,
  onClose,
  token,
  imageUrl,
  detections,
  title,
  summary,
  generatedAt,
  reportId,
}: XrayViewerModalProps) {
  const [blobUrl, setBlobUrl] = useState<string>("");
  const [loadError, setLoadError] = useState<string>("");
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [pendingCenter, setPendingCenter] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const panStartRef = useRef<{
    x: number;
    y: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  // Authed fetch → blob URL whenever the modal opens with a new URL.
  useEffect(() => {
    if (!open || !imageUrl) return;
    let cancelled = false;
    let createdUrl = "";
    setBlobUrl("");
    setLoadError("");
    setNaturalSize(null);

    (async () => {
      try {
        const response = await fetch(toApiUrl(imageUrl), {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const blob = await response.blob();
        createdUrl = URL.createObjectURL(blob);
        if (!cancelled) setBlobUrl(createdUrl);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Failed to load image");
        }
      }
    })();

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [open, imageUrl, token]);

  // Close on Esc.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Validated detections (shared predicate; no local threshold redefinition).
  const strongDetections = useMemo(
    () => detections.filter(isProductionDetection),
    [detections]
  );

  // Precompute polygon geometry exactly ONCE per (detections, image-size)
  // change. Hover/selection state below mutates only CSS attributes on the
  // already-rendered polygons, not their `points` or colors.
  const polygons = useMemo<RenderablePolygon[]>(() => {
    if (!naturalSize) return [];
    return buildRenderablePolygons(strongDetections, naturalSize.w, naturalSize.h);
  }, [strongDetections, naturalSize]);

  const computeFitZoom = (naturalW: number, naturalH: number) => {
    const container = containerRef.current;
    if (!container || naturalW <= 0 || naturalH <= 0) return 1;
    const fit = Math.min(1, container.clientWidth / naturalW, container.clientHeight / naturalH);
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(fit.toFixed(2))));
  };

  const centerViewport = () => {
    const container = containerRef.current;
    if (!container) return;
    container.scrollLeft = Math.max(0, (container.scrollWidth - container.clientWidth) / 2);
    container.scrollTop = Math.max(0, (container.scrollHeight - container.clientHeight) / 2);
  };

  useEffect(() => {
    if (!pendingCenter) return;
    const raf = requestAnimationFrame(() => {
      centerViewport();
      setPendingCenter(false);
    });
    return () => cancelAnimationFrame(raf);
  }, [pendingCenter, zoom, naturalSize]);

  useEffect(() => {
    if (!isPanning) return;
    const stopPan = () => {
      panStartRef.current = null;
      setIsPanning(false);
    };
    window.addEventListener("mouseup", stopPan);
    return () => window.removeEventListener("mouseup", stopPan);
  }, [isPanning]);

  if (!open) return null;

  const displayWidth = naturalSize ? naturalSize.w * zoom : 0;
  const displayHeight = naturalSize ? naturalSize.h * zoom : 0;

  const activeIndex = selected !== null ? selected : hovered;
  const activeDetection =
    activeIndex !== null ? strongDetections[activeIndex] : null;

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-white/6 backdrop-blur-xl"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative flex h-[92vh] w-[94vw] max-w-[1280px] flex-col overflow-hidden rounded-2xl border border-white/25 bg-white/10 text-white shadow-2xl backdrop-blur-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Toolbar */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {title || "X-ray Viewer"}
              {reportId ? (
                <span className="ml-2 text-xs font-normal text-white/55">
                  · Report #{reportId}
                </span>
              ) : null}
            </p>
            {generatedAt ? (
              <p className="text-xs text-white/55">Generated {generatedAt}</p>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(MIN_ZOOM, +(z - 0.25).toFixed(2)))}
              className="rounded-full border border-white/15 p-2 hover:bg-white/10"
              aria-label="Zoom out"
            >
              <ZoomOut size={16} />
            </button>
            <span className="w-12 text-center text-xs tabular-nums text-white/75">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(MAX_ZOOM, +(z + 0.25).toFixed(2)))}
              className="rounded-full border border-white/15 p-2 hover:bg-white/10"
              aria-label="Zoom in"
            >
              <ZoomIn size={16} />
            </button>
            <button
              type="button"
              onClick={() => {
                if (!naturalSize) {
                  setZoom(1);
                  return;
                }
                setZoom(computeFitZoom(naturalSize.w, naturalSize.h));
                setPendingCenter(true);
              }}
              className="rounded-full border border-white/15 p-2 hover:bg-white/10"
              aria-label="Reset view"
            >
              <RotateCcw size={16} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ml-2 rounded-full border border-white/15 p-2 hover:bg-white/10"
              aria-label="Close viewer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body: image + sidebar */}
        <div className="flex min-h-0 flex-1">
          {/* Canvas area */}
          <div
            ref={containerRef}
            className={`relative flex-1 overflow-auto bg-[rgba(10,16,28,0.88)] ${isPanning ? "cursor-grabbing" : "cursor-grab"}`}
            onClick={() => {
              if (suppressClickRef.current) {
                suppressClickRef.current = false;
                return;
              }
              setSelected(null);
            }}
            onMouseDown={(e) => {
              if (e.button !== 0 || !containerRef.current) return;
              panStartRef.current = {
                x: e.clientX,
                y: e.clientY,
                scrollLeft: containerRef.current.scrollLeft,
                scrollTop: containerRef.current.scrollTop,
              };
              setIsPanning(true);
            }}
            onMouseUp={() => {
              panStartRef.current = null;
              setIsPanning(false);
            }}
            onMouseMove={(e) => {
              if (!containerRef.current) return;
              if (panStartRef.current) {
                const dx = e.clientX - panStartRef.current.x;
                const dy = e.clientY - panStartRef.current.y;
                if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
                  suppressClickRef.current = true;
                }
                containerRef.current.scrollLeft = panStartRef.current.scrollLeft - dx;
                containerRef.current.scrollTop = panStartRef.current.scrollTop - dy;
              }
              const rect = containerRef.current.getBoundingClientRect();
              setHoverPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
            }}
            onMouseLeave={() => {
              panStartRef.current = null;
              setIsPanning(false);
              setHovered(null);
              setHoverPos(null);
            }}
          >
            {loadError ? (
              <div className="flex h-full items-center justify-center px-6 text-center">
                <div>
                  <p className="text-rose-300">Failed to load X-ray.</p>
                  <p className="mt-2 text-xs text-white/60">{loadError}</p>
                </div>
              </div>
            ) : !blobUrl ? (
              <div className="flex h-full items-center justify-center text-sm text-white/60">
                Loading X-ray…
              </div>
            ) : (
              <div
                className="relative mx-auto my-6"
                style={{
                  width: displayWidth || "auto",
                  height: displayHeight || "auto",
                }}
              >
                <img
                  src={blobUrl}
                  alt="X-ray"
                  draggable={false}
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
                    setZoom(computeFitZoom(img.naturalWidth, img.naturalHeight));
                    setPendingCenter(true);
                  }}
                  style={{
                    width: displayWidth || "auto",
                    height: displayHeight || "auto",
                    display: "block",
                    userSelect: "none",
                    pointerEvents: "none",
                  }}
                />
                {naturalSize ? (
                  <svg
                    viewBox={`0 0 ${naturalSize.w} ${naturalSize.h}`}
                    width={displayWidth}
                    height={displayHeight}
                    className="absolute inset-0"
                    style={{ pointerEvents: "none" }}
                  >
                    <defs>
                      {/* Soft outer glow used on hover/selected polygons.
                          The filter itself is static so hover just toggles
                          `filter=url(#mask-glow)` on the matching polygon. */}
                      <filter id="mask-glow" x="-20%" y="-20%" width="140%" height="140%">
                        <feGaussianBlur stdDeviation="4" result="blur" />
                        <feMerge>
                          <feMergeNode in="blur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                    </defs>
                    {polygons.map(({ detection, index, color, pointsAttr }) => {
                      const isSelected = selected === index;
                      const isHovered = hovered === index;
                      const isActive = isSelected || isHovered;
                      // Opacity + stroke change ONLY; the `points` string
                      // is identical on every render (precomputed above),
                      // so React reuses the same DOM node and SVG path.
                      const fillOpacity = isActive ? 0.45 : 0.3;
                      const strokeWidth = isActive ? 5 : 2.5;
                      return (
                        <polygon
                          key={`${detection.condition_name}-${index}`}
                          points={pointsAttr}
                          fill={color}
                          fillOpacity={fillOpacity}
                          stroke={color}
                          strokeWidth={strokeWidth}
                          strokeLinejoin="round"
                          filter={isActive ? "url(#mask-glow)" : undefined}
                          style={{
                            pointerEvents: "auto",
                            cursor: "pointer",
                            transition: "fill-opacity 120ms ease",
                          }}
                          onMouseEnter={() => setHovered(index)}
                          onMouseLeave={() => setHovered(null)}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (suppressClickRef.current) {
                              suppressClickRef.current = false;
                              return;
                            }
                            setSelected(index);
                          }}
                        />
                      );
                    })}
                  </svg>
                ) : null}

                {/* Floating hover tooltip near the cursor. */}
                {hovered !== null &&
                hoverPos &&
                strongDetections[hovered] ? (
                  <div
                    className="pointer-events-none absolute z-[10] max-w-[260px] rounded-lg border border-white/25 bg-black/85 px-3 py-2 text-xs text-white shadow-xl"
                    style={{
                      left: Math.min(hoverPos.x + 16, (displayWidth || 0) - 280),
                      top: Math.min(hoverPos.y + 16, (displayHeight || 0) - 80),
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-sm"
                        style={{ background: detectionColor(strongDetections[hovered].condition_name) }}
                      />
                      <span className="font-semibold">
                        {strongDetections[hovered].condition_name}
                      </span>
                    </div>
                    <p className="mt-1 text-white/80">
                      Confidence: {Math.round(Number(strongDetections[hovered].confidence) * 100)}%
                    </p>
                    {strongDetections[hovered].mask_source ? (
                      <p className="text-[10px] text-white/55">
                        source: {strongDetections[hovered].mask_source}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* Sidebar — persistent details for selected (or hovered) region. */}
          <aside className="w-[300px] shrink-0 overflow-y-auto border-l border-white/10 bg-white/6 p-4">
            {summary ? (
              <p className="mb-4 rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs leading-5 text-white/80">
                {summary}
              </p>
            ) : null}
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/55">
              Detections ({strongDetections.length})
            </p>
            {strongDetections.length === 0 ? (
              <p className="text-xs text-white/55">
                No high-confidence findings to display.
              </p>
            ) : (
              <ul className="space-y-2">
                {strongDetections.map((d, idx) => {
                  const color = detectionColor(d.condition_name);
                  const active = activeIndex === idx;
                  return (
                    <li key={`${d.condition_name}-side-${idx}`}>
                      <button
                        type="button"
                        onClick={() => setSelected(idx)}
                        onMouseEnter={() => setHovered(idx)}
                        onMouseLeave={() => setHovered(null)}
                        className={`w-full rounded-lg border p-3 text-left text-xs transition ${
                          active
                            ? "border-white/40 bg-white/10"
                            : "border-white/10 bg-white/[0.02] hover:border-white/25"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block h-3 w-3 rounded-sm"
                            style={{ background: color }}
                          />
                          <span className="flex-1 font-semibold text-white">
                            {idx + 1}. {d.condition_name}
                          </span>
                          <span className="text-white/65">
                            {Math.round(Number(d.confidence) * 100)}%
                          </span>
                        </div>
                        {active ? (
                          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-white/65">
                            <span className="col-span-2">
                              confidence: {Number(d.confidence).toFixed(4)}
                            </span>
                            {d.mask_source ? (
                              <span className="col-span-2">
                                source: {d.mask_source}
                              </span>
                            ) : null}
                            {d.detected_at ? (
                              <span className="col-span-2">
                                detected: {d.detected_at}
                              </span>
                            ) : null}
                            {Array.isArray(d.points) ? (
                              <span className="col-span-2">
                                polygon vertices: {d.points.length}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {activeDetection ? (
              <div
                className="mt-4 rounded-lg border p-3 text-xs"
                style={{
                  borderColor: detectionColor(activeDetection.condition_name),
                  background: "rgba(255,255,255,0.03)",
                }}
              >
                <p className="font-semibold text-white">
                  {activeDetection.condition_name}
                </p>
                <p className="mt-1 text-white/80">
                  Confidence:{" "}
                  {Math.round(Number(activeDetection.confidence) * 100)}%
                </p>
                {selected !== null ? (
                  <p className="mt-1 text-[10px] text-white/45">
                    Click the X-ray to unlock selection.
                  </p>
                ) : (
                  <p className="mt-1 text-[10px] text-white/45">
                    Click the highlighted region to lock these details.
                  </p>
                )}
              </div>
            ) : null}
          </aside>
        </div>
      </div>
    </div>
  );
}
