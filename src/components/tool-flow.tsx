"use client";

import { ReactNode } from "react";
import clsx from "clsx";

export type ToolStage = "setup" | "processing" | "result";

export type FlowPreviewItem = {
  badge: string;
  detail: string;
  id: string;
  name: string;
};

type FlowResult = {
  description: string;
  detail: string;
  filename?: string;
  headline?: string;
  note?: string;
  onDownload: () => void;
  onReset: () => void;
  primaryLabel: string;
};

type ToolFlowProps = {
  emptyDescription: string;
  emptyTitle: string;
  hideSteps?: boolean;
  hideSidebarOnResult?: boolean;
  items: FlowPreviewItem[];
  processingDescription: string;
  processingTitle: string;
  resultContent?: ReactNode;
  result?: FlowResult | null;
  setupContent?: ReactNode;
  sidebar?: ReactNode | null;
  stage: ToolStage;
};

const STEPS: Array<{ key: ToolStage; label: string }> = [
  { key: "setup", label: "Setup" },
  { key: "processing", label: "Processing" },
  { key: "result", label: "Result" },
];

function deriveResultHeadline(result: FlowResult) {
  if (result.headline) {
    return result.headline;
  }

  const label = result.primaryLabel.toLowerCase();

  if (label.includes("pdf/a")) return "PDF/A siap diunduh";
  if (label.includes("signed pdf")) return "File bertanda tangan siap";
  if (label.includes("compressed")) return "File hasil kompres siap";
  if (label.includes("merged")) return "File gabungan siap";
  if (label.includes("powerpoint") || label.includes("pptx")) return "Presentasi siap diunduh";
  if (label.includes("xlsx") || label.includes("excel")) return "Workbook siap diunduh";
  if (label.includes("docx") || label.includes("word")) return "DOCX siap diunduh";
  if (label.includes("images") || label.includes("jpg")) return "Gambar siap diunduh";
  if (label.includes("zip")) return "File hasil siap diunduh";
  if (label.includes("pdf")) return "PDF siap diunduh";

  return "Hasil siap diunduh";
}

export function ToolFlow({
  emptyDescription,
  emptyTitle,
  hideSteps = true,
  hideSidebarOnResult = false,
  items,
  processingDescription,
  processingTitle,
  resultContent,
  result,
  setupContent,
  sidebar,
  stage,
}: ToolFlowProps) {
  const showSidebar = Boolean(sidebar) && !(hideSidebarOnResult && stage === "result");

  return (
    <div className="flowLayout">
      {!hideSteps ? (
        <div className="flowSteps">
          {STEPS.map((step, index) => {
            const activeIndex = STEPS.findIndex((item) => item.key === stage);
            const state =
              index < activeIndex ? "done" : index === activeIndex ? "active" : "idle";

            return (
              <div className={clsx("flowStep", `is-${state}`)} key={step.key}>
                <span className="flowStepNumber">{index + 1}</span>
                <strong>{step.label}</strong>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className={clsx("flowWorkspace", !showSidebar && "isSingle")}>
        <section className="flowCanvas">
          {stage === "setup" ? (
            setupContent ?? (
              items.length > 0 ? (
                <div className="flowFiles">
                  {items.map((item) => (
                    <article className="flowFileCard" key={item.id}>
                      <span className="flowFileBadge">{item.badge}</span>
                      <strong>{item.name}</strong>
                      <span>{item.detail}</span>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="flowEmptyState">
                  <strong>{emptyTitle}</strong>
                  <p>{emptyDescription}</p>
                </div>
              )
            )
          ) : null}

          {stage === "processing" ? (
            <div className="flowProcessingCard">
              <div className="flowSpinner" />
              <strong>{processingTitle}</strong>
              <p>{processingDescription}</p>
            </div>
          ) : null}

          {stage === "result"
            ? resultContent ?? (
                result ? (
                  <div className="flowResultCard">
                    <span className="flowResultBadge">Ready</span>
                    <strong>{deriveResultHeadline(result)}</strong>
                    <p>{result.description}</p>
                    <span className="flowResultMeta">{result.detail}</span>
                    <div className="flowResultActions">
                      <button className="primaryButton flowPrimaryAction" onClick={result.onDownload} type="button">
                        {result.primaryLabel}
                      </button>
                      <button className="secondaryButton flowSecondaryAction" onClick={result.onReset} type="button">
                        Start new
                      </button>
                    </div>
                    {result.note ? <div className="flowResultNote">{result.note}</div> : null}
                  </div>
                ) : null
              )
            : null}
        </section>

        {showSidebar ? <aside className="flowSidebar">{sidebar}</aside> : null}
      </div>
    </div>
  );
}
