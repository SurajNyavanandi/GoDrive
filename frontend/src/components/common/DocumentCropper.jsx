import { useState, useRef, useEffect, useCallback } from 'react';
import { RotateCcw, RotateCw, Crop, Check, X, RefreshCw } from 'lucide-react';
import { formatBytesToMB } from '../../utils/imageCompressor';

const DEFAULT_CARD_CROP = { x: 0.05, y: 0.08, width: 0.9, height: 0.84 };
const DEFAULT_AVATAR_CROP = { x: 0.15, y: 0.1, width: 0.7, height: 0.8 };
const MIN_CROP_SIZE = 0.14;
const MAX_EXPORT_EDGE = 2200;

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * Renders an HTMLImageElement rotated by 0/90/180/270 degrees onto an offscreen canvas.
 */
function renderRotatedImage(img, rotationDeg) {
  const normDeg = ((rotationDeg % 360) + 360) % 360;
  const swap = normDeg === 90 || normDeg === 270;
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const canvas = document.createElement('canvas');
  canvas.width = swap ? srcH : srcW;
  canvas.height = swap ? srcW : srcH;

  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((normDeg * Math.PI) / 180);
  ctx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);
  ctx.restore();
  return canvas;
}

/**
 * Exports the selected normalized crop rectangle from a rotated canvas,
 * capping the largest edge at MAX_EXPORT_EDGE (2200px) for sharp OCR and fast Cloudinary upload.
 */
function exportCroppedCanvas(rotatedCanvas, crop) {
  const sx = Math.round(crop.x * rotatedCanvas.width);
  const sy = Math.round(crop.y * rotatedCanvas.height);
  const sw = Math.max(20, Math.round(crop.width * rotatedCanvas.width));
  const sh = Math.max(20, Math.round(crop.height * rotatedCanvas.height));

  let outW = sw;
  let outH = sh;
  const maxDim = Math.max(outW, outH);
  if (maxDim > MAX_EXPORT_EDGE) {
    const scale = MAX_EXPORT_EDGE / maxDim;
    outW = Math.round(outW * scale);
    outH = Math.round(outH * scale);
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;

  const ctx = outCanvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(rotatedCanvas, sx, sy, sw, sh, 0, 0, outW, outH);
  return outCanvas;
}

export default function DocumentCropper({
  isOpen,
  imageSrc,
  fileName = 'document.jpg',
  originalSizeBytes = 0,
  documentType = 'licensePhoto',
  onCancel,
  onConfirm,
}) {
  const isAvatar = documentType === 'photo' || documentType === 'editPhoto';
  const defaultCrop = isAvatar ? DEFAULT_AVATAR_CROP : DEFAULT_CARD_CROP;

  const [rotation, setRotation] = useState(0);
  const [crop, setCrop] = useState(defaultCrop);
  const [rotatedPreviewUrl, setRotatedPreviewUrl] = useState('');
  const [exporting, setExporting] = useState(false);

  const sourceImgRef = useRef(null);
  const rotatedCanvasRef = useRef(null);
  const containerRef = useRef(null);
  const dragStateRef = useRef(null);

  const docTitle =
    documentType === 'licensePhoto'
      ? 'Crop & Rotate Driving License'
      : documentType === 'aadhaarPhoto'
      ? 'Crop & Rotate Aadhaar Card'
      : 'Crop & Rotate Profile Photo';

  // Load & render initial rotated image asynchronously inside onload callback
  useEffect(() => {
    if (!isOpen || !imageSrc) return;
    let active = true;

    const img = new Image();
    img.onload = () => {
      if (!active) return;
      sourceImgRef.current = img;
      setRotation(0);
      setCrop(isAvatar ? DEFAULT_AVATAR_CROP : DEFAULT_CARD_CROP);
      const canvas = renderRotatedImage(img, 0);
      rotatedCanvasRef.current = canvas;
      setRotatedPreviewUrl(canvas.toDataURL('image/jpeg', 0.94));
    };
    img.src = imageSrc;
    return () => {
      active = false;
    };
  }, [isOpen, imageSrc, isAvatar]);

  // Re-render offscreen rotated preview on 90-deg rotation change
  useEffect(() => {
    const img = sourceImgRef.current;
    if (!isOpen || !img) return;
    const canvas = renderRotatedImage(img, rotation);
    rotatedCanvasRef.current = canvas;
    setRotatedPreviewUrl(canvas.toDataURL('image/jpeg', 0.94));
  }, [isOpen, rotation]);

  const handlePointerMove = useCallback((e) => {
    const drag = dragStateRef.current;
    const container = containerRef.current;
    if (!drag || !container) return;

    const rect = container.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const dx = (e.clientX - drag.startX) / rect.width;
    const dy = (e.clientY - drag.startY) / rect.height;
    const orig = drag.startCrop;

    if (drag.mode === 'move') {
      const nextX = clamp(orig.x + dx, 0, 1 - orig.width);
      const nextY = clamp(orig.y + dy, 0, 1 - orig.height);
      setCrop({ ...orig, x: nextX, y: nextY });
      return;
    }

    let { x, y, width, height } = orig;
    if (drag.mode.includes('w')) {
      const newX = clamp(orig.x + dx, 0, orig.x + orig.width - MIN_CROP_SIZE);
      width = orig.width + (orig.x - newX);
      x = newX;
    }
    if (drag.mode.includes('e')) {
      width = clamp(orig.width + dx, MIN_CROP_SIZE, 1 - orig.x);
    }
    if (drag.mode.includes('n')) {
      const newY = clamp(orig.y + dy, 0, orig.y + orig.height - MIN_CROP_SIZE);
      height = orig.height + (orig.y - newY);
      y = newY;
    }
    if (drag.mode.includes('s')) {
      height = clamp(orig.height + dy, MIN_CROP_SIZE, 1 - orig.y);
    }

    setCrop({ x, y, width, height });
  }, []);

  const stopDragging = useCallback(() => {
    dragStateRef.current = null;
  }, []);

  useEffect(() => {
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', stopDragging);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopDragging);
      window.removeEventListener('pointercancel', stopDragging);
    };
  }, [handlePointerMove, stopDragging]);

  const handleStartDrag = (e, mode) => {
    e.preventDefault();
    e.stopPropagation();
    dragStateRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
    };
  };

  const handleConfirmCrop = async () => {
    const rotatedCanvas = rotatedCanvasRef.current;
    if (!rotatedCanvas) return;

    setExporting(true);
    try {
      const croppedCanvas = exportCroppedCanvas(rotatedCanvas, crop);
      const quality = isAvatar ? 0.88 : 0.92;
      const dataUrl = croppedCanvas.toDataURL('image/jpeg', quality);

      const blob = await new Promise((resolve) =>
        croppedCanvas.toBlob(resolve, 'image/jpeg', quality)
      );

      if (!blob) {
        setExporting(false);
        return;
      }

      const safeBaseName = String(fileName || 'document')
        .replace(/\.[^/.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_');
      const croppedFile = new File([blob], `${safeBaseName}_cropped.jpg`, {
        type: 'image/jpeg',
        lastModified: Date.now(),
      });

      const originalBytes = originalSizeBytes || croppedFile.size;
      onConfirm({
        file: croppedFile,
        dataUrl,
        canvas: croppedCanvas,
        originalSizeMB: formatBytesToMB(originalBytes),
        compressedSizeMB: formatBytesToMB(croppedFile.size),
        wasCompressed: croppedFile.size < originalBytes,
      });
    } finally {
      setExporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={docTitle}
    >
      <div className="w-full max-w-2xl bg-white rounded-3xl border border-neutral-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-neutral-100 bg-neutral-50">
          <div className="flex items-center gap-2.5">
            <span className="p-2 bg-neutral-950 text-white rounded-xl">
              <Crop className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-neutral-950 font-sans">
                {docTitle}
              </h3>
              <p className="text-[11px] text-neutral-500">
                {isAvatar
                  ? 'Center your face cleanly inside the frame'
                  : 'Align card edges & rotate upright for instant auto-extraction'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className="p-2 text-neutral-400 hover:text-neutral-900 rounded-full hover:bg-neutral-200/60 transition-colors cursor-pointer"
            aria-label="Close cropper"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Canvas / Crop Viewport */}
        <div className="flex-1 overflow-auto bg-neutral-950 p-4 sm:p-6 flex items-center justify-center min-h-64">
          {!rotatedPreviewUrl ? (
            <div className="text-neutral-400 text-xs flex items-center gap-2 py-12">
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Preparing image preview...</span>
            </div>
          ) : (
            <div
              ref={containerRef}
              className="relative inline-block select-none touch-none max-w-full"
            >
              <img
                src={rotatedPreviewUrl}
                alt="Document to crop"
                draggable={false}
                className="block max-w-full max-h-[52vh] w-auto h-auto rounded-lg pointer-events-none"
              />

              {/* Darkened outside scrim & active draggable crop window */}
              <div
                onPointerDown={(e) => handleStartDrag(e, 'move')}
                style={{
                  left: `${crop.x * 100}%`,
                  top: `${crop.y * 100}%`,
                  width: `${crop.width * 100}%`,
                  height: `${crop.height * 100}%`,
                  boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.58)',
                }}
                className="absolute border-2 border-emerald-400 cursor-move"
              >
                {/* Rule-of-thirds guides */}
                <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
                  <div className="border-r border-b border-white/25" />
                  <div className="border-r border-b border-white/25" />
                  <div className="border-b border-white/25" />
                  <div className="border-r border-b border-white/25" />
                  <div className="border-r border-b border-white/25" />
                  <div className="border-b border-white/25" />
                  <div className="border-r border-white/25" />
                  <div className="border-r border-white/25" />
                  <div />
                </div>

                {/* Corner Resize Handles */}
                {[
                  { dir: 'nw', pos: '-top-2 -left-2 cursor-nwse-resize' },
                  { dir: 'ne', pos: '-top-2 -right-2 cursor-nesw-resize' },
                  { dir: 'sw', pos: '-bottom-2 -left-2 cursor-nesw-resize' },
                  { dir: 'se', pos: '-bottom-2 -right-2 cursor-nwse-resize' },
                ].map((h) => (
                  <div
                    key={h.dir}
                    onPointerDown={(e) => handleStartDrag(e, h.dir)}
                    className={`absolute w-4 h-4 bg-white border-2 border-emerald-500 rounded-full shadow-md ${h.pos}`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-5 sm:px-6 py-4 bg-white border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRotation((r) => (r - 90 + 360) % 360)}
              className="px-3 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Rotate -90°</span>
            </button>
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="px-3 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Rotate +90°</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRotation(0);
                setCrop(defaultCrop);
              }}
              className="px-3 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-600 rounded-xl text-xs font-medium transition-colors cursor-pointer"
            >
              Reset
            </button>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-full text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={exporting || !rotatedPreviewUrl}
              onClick={handleConfirmCrop}
              className="px-5 py-2.5 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-50 text-white rounded-full text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              {exporting ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>{isAvatar ? 'Apply Crop' : 'Apply Crop & Auto-Extract'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
