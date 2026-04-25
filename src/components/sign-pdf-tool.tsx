"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { FileUploadSurface } from "@/components/file-upload-surface";
import { ToolFlow, type ToolStage } from "@/components/tool-flow";
import { useDownloadArtifact } from "@/hooks/use-download-artifact";
import { usePdfPagePreview } from "@/hooks/use-pdf-page-preview";
import { recordRecentJob } from "@/lib/recent-jobs";
import { getErrorMessage, getFilenameFromDisposition } from "@/lib/tool-client";

type SignatureMode = "draw" | "image" | "text";

const CANVAS_WIDTH = 900;
const CANVAS_HEIGHT = 280;
const DEFAULT_SIGNATURE_ANCHOR = { x: 0.78, y: 0.82 };
const DEFAULT_SIGNATURE_SCALE = 1;
const MIN_SIGNATURE_SCALE = 0.72;
const MAX_SIGNATURE_SCALE = 1.9;
const SIGNATURE_SIZE_PRESETS = [
  { label: "S", value: 0.82 },
  { label: "M", value: 1 },
  { label: "L", value: 1.24 },
] as const;
const SIGNATURE_SNAP_PRESETS = [
  { anchor: { x: 0.14, y: 0.16 }, label: "Top left" },
  { anchor: { x: 0.86, y: 0.16 }, label: "Top right" },
  { anchor: { x: 0.14, y: 0.84 }, label: "Bottom left" },
  { anchor: { x: 0.86, y: 0.84 }, label: "Bottom right" },
  { anchor: { x: 0.5, y: 0.5 }, label: "Center" },
] as const;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function SignaturePad({
  onChange,
  value,
}: {
  onChange: (value: string) => void;
  value: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }

    context.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    context.lineCap = "round";
    context.lineJoin = "round";
    context.lineWidth = 3;
    context.strokeStyle = "#111111";

    if (!value) {
      return;
    }

    const image = new Image();
    image.onload = () => {
      context.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      context.drawImage(image, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    };
    image.src = value;
  }, [value]);

  function getPoint(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) {
      return { x: 0, y: 0 };
    }

    const bounds = canvas.getBoundingClientRect();
    const scaleX = CANVAS_WIDTH / bounds.width;
    const scaleY = CANVAS_HEIGHT / bounds.height;

    return {
      x: (event.clientX - bounds.left) * scaleX,
      y: (event.clientY - bounds.top) * scaleY,
    };
  }

  function beginStroke(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) {
      return;
    }

    const point = getPoint(event);
    isDrawingRef.current = true;
    canvas.setPointerCapture(event.pointerId);
    context.beginPath();
    context.moveTo(point.x, point.y);
  }

  function extendStroke(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current) {
      return;
    }

    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) {
      return;
    }

    const point = getPoint(event);
    context.lineTo(point.x, point.y);
    context.stroke();
  }

  function endStroke(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas || !isDrawingRef.current) {
      return;
    }

    isDrawingRef.current = false;
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    onChange(canvas.toDataURL("image/png"));
  }

  function clearPad() {
    onChange("");
  }

  return (
    <div className="signatureCanvasShell">
      <div className="signatureCanvasHeader">
        <strong>Draw signature</strong>
        <button className="miniAction" onClick={clearPad} type="button">
          Clear
        </button>
      </div>
      <canvas
        className="signatureCanvas"
        height={CANVAS_HEIGHT}
        onPointerDown={beginStroke}
        onPointerMove={extendStroke}
        onPointerUp={endStroke}
        onPointerLeave={(event) => endStroke(event)}
        ref={canvasRef}
        width={CANVAS_WIDTH}
      />
      <p className="fieldHint">Gambar tanda tangan langsung di area ini. Cocok juga untuk HP atau tablet.</p>
    </div>
  );
}

export function SignPdfTool() {
  const pathname = usePathname();
  const previewPageRef = useRef<HTMLDivElement | null>(null);
  const badgeRef = useRef<HTMLDivElement | null>(null);
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const activePointerIdRef = useRef<number | null>(null);
  const interactionModeRef = useRef<"drag" | "resize" | null>(null);
  const resizeStartRef = useRef({ scale: DEFAULT_SIGNATURE_SCALE, x: 0, y: 0 });
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [signatureImagePreviewUrl, setSignatureImagePreviewUrl] = useState("");
  const [signatureMode, setSignatureMode] = useState<SignatureMode>("draw");
  const [signatureText, setSignatureText] = useState("");
  const [drawDataUrl, setDrawDataUrl] = useState("");
  const [includeDate, setIncludeDate] = useState(true);
  const [pageScope, setPageScope] = useState<"all" | "current" | "custom">("current");
  const [pageSelection, setPageSelection] = useState("");
  const [pageNumber, setPageNumber] = useState("1");
  const [anchor, setAnchor] = useState(DEFAULT_SIGNATURE_ANCHOR);
  const [signatureScale, setSignatureScale] = useState(DEFAULT_SIGNATURE_SCALE);
  const [signatureOpacity, setSignatureOpacity] = useState(0.94);
  const [signatureRotation, setSignatureRotation] = useState(0);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { artifact, clearArtifact, downloadArtifact, replaceArtifact } = useDownloadArtifact();
  const {
    error: previewError,
    isLoading: isPreviewLoading,
    loadPreview,
    pageCount,
    pages,
    resetPreview,
  } = usePdfPagePreview();

  const stage: ToolStage = isSubmitting ? "processing" : artifact ? "result" : "setup";

  const activePageNumber = pages.length
    ? clamp(Number.parseInt(pageNumber || "1", 10) || 1, 1, pages.length)
    : Math.max(Number.parseInt(pageNumber || "1", 10) || 1, 1);
  const activePreviewPage =
    pages.find((page) => page.pageNumber === activePageNumber) ?? pages[0] ?? null;

  function resetFlow() {
    if (signatureImagePreviewUrl) {
      URL.revokeObjectURL(signatureImagePreviewUrl);
    }
    setPdfFile(null);
    setSignatureFile(null);
    setSignatureImagePreviewUrl("");
    setSignatureMode("draw");
    setSignatureText("");
    setDrawDataUrl("");
    setIncludeDate(true);
    setPageScope("current");
    setPageSelection("");
    setPageNumber("1");
    setAnchor(DEFAULT_SIGNATURE_ANCHOR);
    setSignatureScale(DEFAULT_SIGNATURE_SCALE);
    setSignatureOpacity(0.94);
    setSignatureRotation(0);
    setMessage("");
    clearArtifact();
    resetPreview();
  }

  function touchConfig() {
    clearArtifact();
    setMessage("");
  }

  const clampAnchorToBounds = useCallback((nextAnchor = anchor) => {
    const container = previewPageRef.current;
    const badge = badgeRef.current;
    if (!container || !badge) {
      return nextAnchor;
    }

    const containerRect = container.getBoundingClientRect();
    const badgeRect = badge.getBoundingClientRect();
    if (!containerRect.width || !containerRect.height) {
      return nextAnchor;
    }

    const minX = Math.min(0.5, (badgeRect.width / 2) / containerRect.width);
    const minY = Math.min(0.5, (badgeRect.height / 2) / containerRect.height);
    const maxX = Math.max(minX, 1 - minX);
    const maxY = Math.max(minY, 1 - minY);

    const nextX = clamp(nextAnchor.x, minX, maxX);
    const nextY = clamp(nextAnchor.y, minY, maxY);

    if (Math.abs(nextAnchor.x - nextX) < 0.0001 && Math.abs(nextAnchor.y - nextY) < 0.0001) {
      return nextAnchor;
    }

    return {
      x: nextX,
      y: nextY,
    };
  }, [anchor]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setAnchor((current) => clampAnchorToBounds(current));
    });

    return () => window.cancelAnimationFrame(frame);
  }, [
    activePageNumber,
    anchor.x,
    anchor.y,
    clampAnchorToBounds,
    drawDataUrl,
    includeDate,
    pages.length,
    signatureImagePreviewUrl,
    signatureMode,
    signatureText,
  ]);

  async function handlePdfSelection(files: File[]) {
    const nextFile = files[0] ?? null;
    setPdfFile(nextFile);
    setPageNumber("1");
    setAnchor(DEFAULT_SIGNATURE_ANCHOR);
    setSignatureScale(DEFAULT_SIGNATURE_SCALE);
    setSignatureOpacity(0.94);
    setSignatureRotation(0);
    touchConfig();

    if (!nextFile) {
      resetPreview();
      return;
    }

    await loadPreview(nextFile);
  }

  function updateAnchorFromPointer(clientX: number, clientY: number) {
    const container = previewPageRef.current;
    const badge = badgeRef.current;
    if (!container || !badge) {
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const badgeRect = badge.getBoundingClientRect();
    const left = clientX - containerRect.left - dragOffsetRef.current.x;
    const top = clientY - containerRect.top - dragOffsetRef.current.y;
    const rawAnchor = {
      x: (left + badgeRect.width / 2) / containerRect.width,
      y: (top + badgeRect.height / 2) / containerRect.height,
    };

    setAnchor(clampAnchorToBounds(rawAnchor));
  }

  function beginDrag(event: React.PointerEvent<HTMLDivElement>) {
    const badge = badgeRef.current;
    if (!badge) {
      return;
    }

    const badgeRect = badge.getBoundingClientRect();
    activePointerIdRef.current = event.pointerId;
    interactionModeRef.current = "drag";
    dragOffsetRef.current = {
      x: event.clientX - badgeRect.left,
      y: event.clientY - badgeRect.top,
    };
    badge.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (activePointerIdRef.current !== event.pointerId) {
      return;
    }

    event.preventDefault();

    if (interactionModeRef.current === "resize") {
      const deltaX = event.clientX - resizeStartRef.current.x;
      const deltaY = event.clientY - resizeStartRef.current.y;
      const nextScale = clamp(
        resizeStartRef.current.scale + (deltaX + deltaY) / 280,
        MIN_SIGNATURE_SCALE,
        MAX_SIGNATURE_SCALE,
      );
      setSignatureScale(nextScale);
      return;
    }

    updateAnchorFromPointer(event.clientX, event.clientY);
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>) {
    const badge = badgeRef.current;
    if (activePointerIdRef.current !== event.pointerId) {
      return;
    }

    activePointerIdRef.current = null;
    interactionModeRef.current = null;
    if (badge?.hasPointerCapture(event.pointerId)) {
      badge.releasePointerCapture(event.pointerId);
    }
    touchConfig();
  }

  function beginResize(event: React.PointerEvent<HTMLButtonElement>) {
    const badge = badgeRef.current;
    if (!badge) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    activePointerIdRef.current = event.pointerId;
    interactionModeRef.current = "resize";
    resizeStartRef.current = {
      scale: signatureScale,
      x: event.clientX,
      y: event.clientY,
    };
    badge.setPointerCapture(event.pointerId);
  }

  const signaturePreviewContent =
    signatureMode === "text"
      ? signatureText.trim() || "Signature"
      : signatureMode === "draw"
        ? drawDataUrl
        : signatureImagePreviewUrl;
  const appliesToLabel =
    pageScope === "all"
      ? "Semua halaman"
      : pageScope === "custom"
        ? pageSelection.trim() || "Halaman pilihan"
        : `Halaman ${activePageNumber}`;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!pdfFile) {
      setMessage("Pilih satu file PDF dulu.");
      return;
    }

    if (signatureMode === "image" && !signatureFile) {
      setMessage("Pilih gambar tanda tangan untuk mode image.");
      return;
    }

    if (signatureMode === "text" && !signatureText.trim()) {
      setMessage("Isi nama atau teks tanda tangan dulu.");
      return;
    }

    if (signatureMode === "draw" && !drawDataUrl) {
      setMessage("Gambar tanda tangan dulu di canvas.");
      return;
    }

    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("pdf", pdfFile);
      formData.append("pageNumber", `${activePageNumber}`);
      formData.append("pageScope", pageScope);
      formData.append("pageSelection", pageSelection.trim());
      formData.append("anchorX", `${anchor.x}`);
      formData.append("anchorY", `${anchor.y}`);
      formData.append("signatureScale", `${signatureScale}`);
      formData.append("signatureOpacity", `${signatureOpacity}`);
      formData.append("signatureRotation", `${signatureRotation}`);
      formData.append("signatureMode", signatureMode);
      formData.append("includeDate", includeDate ? "true" : "false");

      if (signatureMode === "image" && signatureFile) {
        formData.append("signature", signatureFile);
      }

      if (signatureMode === "text") {
        formData.append("signatureText", signatureText.trim());
      }

      if (signatureMode === "draw") {
        formData.append("drawDataUrl", drawDataUrl);
      }

      const response = await fetch("/api/tools/sign-pdf", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const blob = await response.blob();
      const resolvedFilename = getFilenameFromDisposition(response, "signed-pdf.pdf");
      replaceArtifact(blob, resolvedFilename);
      recordRecentJob({
        href: pathname,
        inputLabel: pdfFile.name,
        outputLabel: resolvedFilename,
        size: blob.size,
        tool: "Sign PDF",
      });
      setMessage("PDF bertanda tangan sudah siap.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Sign PDF gagal.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const sidebar =
    stage === "result" && artifact ? null : (
      <form className="flowSidebarCard" onSubmit={handleSubmit}>
        <h4>Sign PDF</h4>
        <div className="toolStatGrid compact">
          <article className="toolStatCard">
            <span>Mode</span>
            <strong>{signatureMode === "draw" ? "Draw" : signatureMode === "text" ? "Type" : "Image"}</strong>
          </article>
          <article className="toolStatCard">
            <span>Target</span>
            <strong>{appliesToLabel}</strong>
          </article>
          <article className="toolStatCard">
            <span>Opacity</span>
            <strong>{Math.round(signatureOpacity * 100)}%</strong>
          </article>
        </div>
        <div className="toolForm">
          <div className="field">
            <span>Signature mode</span>
            <div className="signatureModeRow">
              {(["draw", "text", "image"] as SignatureMode[]).map((mode) => (
                <button
                  className={`chip ${signatureMode === mode ? "active" : ""}`}
                  key={mode}
                  onClick={() => {
                    setSignatureMode(mode);
                    touchConfig();
                  }}
                  type="button"
                >
                  {mode === "draw" ? "Draw" : mode === "text" ? "Type" : "Image"}
                </button>
              ))}
            </div>
          </div>

          {signatureMode === "draw" ? (
            <SignaturePad
              onChange={(value) => {
                setDrawDataUrl(value);
                touchConfig();
              }}
              value={drawDataUrl}
            />
          ) : null}

          {signatureMode === "image" ? (
            <FileUploadSurface
              accept=".png,.jpg,.jpeg,.webp"
              buttonLabel={signatureFile ? "Ganti gambar" : "Pilih gambar tanda tangan"}
              description="Upload PNG, JPG, atau WEBP tanda tangan yang sudah kamu punya."
              label="Signature image"
              onFilesSelected={(files) => {
                if (signatureImagePreviewUrl) {
                  URL.revokeObjectURL(signatureImagePreviewUrl);
                }

                const nextFile = files[0] ?? null;
                setSignatureFile(nextFile);
                setSignatureImagePreviewUrl(nextFile ? URL.createObjectURL(nextFile) : "");
                touchConfig();
              }}
              selectedText={signatureFile ? signatureFile.name : undefined}
              title="Gambar tanda tangan"
            />
          ) : null}

          {signatureMode === "text" ? (
            <div className="signatureTextCard">
              <label className="field">
                <span>Signature text</span>
                <input
                  onChange={(event) => {
                    setSignatureText(event.target.value);
                    touchConfig();
                  }}
                  placeholder="Contoh: Eky Dian Saputra"
                  type="text"
                  value={signatureText}
                />
              </label>
              <div className="signatureTextPreview">
                <span>Preview</span>
                <strong>{signatureText.trim() || "Nama tanda tangan muncul di sini"}</strong>
              </div>
            </div>
          ) : null}

          <label className="field">
            <span>Preview page</span>
            <input
              max={pageCount || undefined}
              min={1}
              onChange={(event) => {
                setPageNumber(event.target.value);
                touchConfig();
              }}
              type="number"
              value={`${activePageNumber}`}
            />
          </label>
          <div className="field">
            <span>Apply to</span>
            <div className="signatureModeRow">
              {([
                ["current", "Current page"],
                ["all", "All pages"],
                ["custom", "Custom pages"],
              ] as const).map(([scope, label]) => (
                <button
                  className={`chip ${pageScope === scope ? "active" : ""}`}
                  key={scope}
                  onClick={() => {
                    setPageScope(scope);
                    touchConfig();
                  }}
                  type="button"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {pageScope === "custom" ? (
            <label className="field">
              <span>Custom pages</span>
              <input
                onChange={(event) => {
                  setPageSelection(event.target.value);
                  touchConfig();
                }}
                placeholder="Contoh: 1,3,5-7"
                type="text"
                value={pageSelection}
              />
              <small className="fieldHint">Pakai koma atau range. Contoh: `1,3,5-7`.</small>
            </label>
          ) : null}
          <div className="field">
            <span>Quick size</span>
            <div className="signatureModeRow">
              {SIGNATURE_SIZE_PRESETS.map((preset) => (
                <button
                  className={`chip ${Math.abs(signatureScale - preset.value) < 0.08 ? "active" : ""}`}
                  key={preset.label}
                  onClick={() => {
                    setSignatureScale(preset.value);
                    touchConfig();
                  }}
                  type="button"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span>Opacity</span>
            <input
              max="1"
              min="0.35"
              onChange={(event) => {
                setSignatureOpacity(Number.parseFloat(event.target.value) || 1);
                touchConfig();
              }}
              step="0.05"
              type="range"
              value={signatureOpacity}
            />
            <small className="fieldHint">{Math.round(signatureOpacity * 100)}% opacity</small>
          </label>
          <label className="field">
            <span>Rotate</span>
            <input
              max="24"
              min="-24"
              onChange={(event) => {
                setSignatureRotation(Number.parseInt(event.target.value, 10) || 0);
                touchConfig();
              }}
              step="1"
              type="range"
              value={signatureRotation}
            />
            <small className="fieldHint">
              {signatureRotation > 0 ? "+" : ""}
              {signatureRotation}°
            </small>
          </label>
          <div className="field">
            <span>Snap position</span>
            <div className="signatureModeRow">
              {SIGNATURE_SNAP_PRESETS.map((preset) => (
                <button
                  className={`chip ${
                    Math.abs(anchor.x - preset.anchor.x) < 0.03 &&
                    Math.abs(anchor.y - preset.anchor.y) < 0.03
                      ? "active"
                      : ""
                  }`}
                  key={preset.label}
                  onClick={() => {
                    setAnchor(preset.anchor);
                    touchConfig();
                  }}
                  type="button"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <label className="signatureToggle">
            <input
              checked={includeDate}
              onChange={(event) => {
                setIncludeDate(event.target.checked);
                touchConfig();
              }}
              type="checkbox"
            />
            <span>Add automatic date stamp</span>
          </label>
          <button className="primaryButton flowSubmitButton" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Processing..." : "Sign PDF"}
          </button>
          {message ? <p className={`message ${artifact ? "success" : "error"}`}>{message}</p> : null}
        </div>
      </form>
    );

  const setupContent = (
    <div className="flowSetupCanvas">
      {!pdfFile ? (
        <FileUploadSurface
          accept=".pdf"
          buttonLabel="Pilih PDF"
          description="Masukkan PDF dulu, nanti preview-nya langsung muncul dan tanda tangan bisa kamu drag ke posisi yang pas."
          label="PDF"
          onFilesSelected={handlePdfSelection}
          title="Choose PDF"
        />
      ) : (
        <div className="signaturePlacementCard">
          <div className="signaturePlacementHeader">
            <div>
              <span className="panelLabel">Preview</span>
              <strong>Taruh tanda tangan persis di tempat yang kamu mau</strong>
            </div>
            <div className="signaturePlacementHeaderActions">
              <span className="statusPill">{appliesToLabel}</span>
              <button
                className="miniAction"
                onClick={() => {
                  void handlePdfSelection([]);
                }}
                type="button"
              >
                Ganti PDF
              </button>
            </div>
          </div>
          <div className="signaturePlacementStage">
            {isPreviewLoading ? (
              <div className="flowProcessingCard compactPreviewState">
                <div className="flowSpinner" />
                <strong>Preparing PDF preview</strong>
                <p>Preview lagi disiapkan supaya tanda tangan bisa langsung kamu geser.</p>
              </div>
            ) : activePreviewPage ? (
              <div className="signaturePlacementPreview">
                <div
                  className="signaturePlacementPage isInteractive"
                  ref={previewPageRef}
                  style={{
                    aspectRatio: `${activePreviewPage.imageWidth} / ${activePreviewPage.imageHeight}`,
                  }}
                >
                  <img
                    alt={`Preview page ${activePageNumber}`}
                    className="signaturePlacementImage"
                    src={activePreviewPage.imageUrl}
                  />
                  <div
                    className="signaturePlacementBadge isFloating"
                    onPointerDown={beginDrag}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    style={{
                      left: `${anchor.x * 100}%`,
                      opacity: signatureOpacity,
                      top: `${anchor.y * 100}%`,
                      transform: `translate(-50%, -50%) rotate(${signatureRotation}deg) scale(${signatureScale})`,
                    }}
                    ref={badgeRef}
                  >
                    {signatureMode === "text" ? <strong>{signaturePreviewContent}</strong> : null}
                    {(signatureMode === "draw" || signatureMode === "image") && signaturePreviewContent ? (
                      <img alt="Signature preview" src={signaturePreviewContent} />
                    ) : null}
                    {includeDate ? <small>{new Date().toLocaleDateString("id-ID")}</small> : null}
                    <button
                      aria-label="Resize signature"
                      className="signaturePlacementResizeHandle"
                      onPointerDown={beginResize}
                      type="button"
                    />
                  </div>
                </div>

                {pages.length > 1 ? (
                  <div className="signaturePlacementThumbStrip">
                    {pages.map((page) => (
                      <button
                        className={`signaturePlacementThumb ${page.pageNumber === activePageNumber ? "isActive" : ""}`}
                        key={page.pageNumber}
                        onClick={() => {
                          setPageNumber(`${page.pageNumber}`);
                          touchConfig();
                        }}
                        type="button"
                      >
                        <img alt={`Page ${page.pageNumber}`} src={page.imageUrl} />
                        <span>p. {page.pageNumber}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="flowEmptyState compact">
                <strong>Preview belum muncul</strong>
                <p>Pilih satu PDF dulu, nanti kamu bisa drag tanda tangan ke posisi mana pun.</p>
              </div>
            )}
          </div>
          {previewError ? <p className="message error">{previewError}</p> : null}
          <div className="toolHintRow">
            <div className="toolHintPill">
              <strong>Drag langsung</strong>
              <span>Geser tanda tangan ke posisi yang pas, lalu resize kalau perlu.</span>
            </div>
            <div className="toolHintPill">
              <strong>Multi-page</strong>
              <span>Pilih current, all, atau custom pages kalau mau sekali pasang langsung banyak halaman.</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="toolStack">
      <ToolFlow
        emptyDescription="Upload satu PDF lalu pilih cara tanda tangannya: gambar, teks, atau gambar langsung di canvas."
        emptyTitle="No files selected"
        items={[]}
        processingDescription="Sedang menempelkan tanda tangan dan stempel tanggal ke PDF."
        processingTitle="Signing PDF"
        result={
          artifact
            ? {
                description: "Tanda tanganmu sudah masuk rapi dan siap dipakai.",
                detail:
                  pageScope === "all"
                    ? "Terapkan ke semua halaman."
                    : pageScope === "custom"
                      ? `Terapkan ke ${pageSelection.trim() || "halaman pilihan"}.`
                      : `Terapkan ke halaman ${activePageNumber}.`,
                filename: artifact.filename,
                headline: "File bertanda tangan siap",
                onDownload: downloadArtifact,
                onReset: resetFlow,
                primaryLabel: "Download signed PDF",
              }
            : null
        }
        setupContent={setupContent}
        sidebar={sidebar}
        stage={stage}
      />
    </div>
  );
}
