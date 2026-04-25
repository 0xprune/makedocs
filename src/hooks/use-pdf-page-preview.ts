"use client";

import { useCallback, useState } from "react";
import { getErrorMessage } from "@/lib/tool-client";

export type PdfPagePreviewItem = {
  imageUrl: string;
  imageHeight: number;
  imageWidth: number;
  pageNumber: number;
};

type PdfPagePreviewPayload = {
  pageCount: number;
  pages: PdfPagePreviewItem[];
};

type PdfPagePreviewState = {
  error: string;
  isLoading: boolean;
  pageCount: number;
  pages: PdfPagePreviewItem[];
};

export function usePdfPagePreview() {
  const [state, setState] = useState<PdfPagePreviewState>({
    error: "",
    isLoading: false,
    pageCount: 0,
    pages: [],
  });

  const loadPreview = useCallback(async (file: File) => {
    setState((current) => ({ ...current, error: "", isLoading: true }));

    try {
      const formData = new FormData();
      formData.append("files", file);

      const response = await fetch("/api/tools/pdf-pages-preview", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const payload = (await response.json()) as {
        pageCount: number;
        pages: Array<{ imageBase64: string; imageHeight: number; imageWidth: number; pageNumber: number }>;
      };

      const nextPayload: PdfPagePreviewPayload = {
        pageCount: payload.pageCount,
        pages: payload.pages.map((page) => ({
          imageHeight: page.imageHeight,
          imageUrl: `data:image/jpeg;base64,${page.imageBase64}`,
          imageWidth: page.imageWidth,
          pageNumber: page.pageNumber,
        })),
      };

      setState({
        error: "",
        isLoading: false,
        pageCount: nextPayload.pageCount,
        pages: nextPayload.pages,
      });
      return nextPayload;
    } catch (error) {
      setState({
        error: error instanceof Error ? error.message : "Preview halaman PDF gagal diproses.",
        isLoading: false,
        pageCount: 0,
        pages: [],
      });
      return null;
    }
  }, []);

  const resetPreview = useCallback(() => {
    setState({
      error: "",
      isLoading: false,
      pageCount: 0,
      pages: [],
    });
  }, []);

  return {
    ...state,
    loadPreview,
    resetPreview,
  };
}
