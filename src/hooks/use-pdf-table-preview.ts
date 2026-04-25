"use client";

import { useCallback, useState } from "react";
import { getErrorMessage } from "@/lib/tool-client";

type PdfTablePreviewState = {
  error: string;
  isLoading: boolean;
  pages: Array<{
    pageNumber: number;
    rows: string[][];
  }>;
};

export function usePdfTablePreview() {
  const [state, setState] = useState<PdfTablePreviewState>({
    error: "",
    isLoading: false,
    pages: [],
  });

  const loadPreview = useCallback(async (file: File) => {
    setState((current) => ({ ...current, error: "", isLoading: true }));

    try {
      const formData = new FormData();
      formData.append("files", file);

      const response = await fetch("/api/tools/pdf-to-excel/preview", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const payload = (await response.json()) as {
        pages: Array<{ pageNumber: number; rows: string[][] }>;
      };

      setState({
        error: "",
        isLoading: false,
        pages: payload.pages,
      });
    } catch (error) {
      setState({
        error: error instanceof Error ? error.message : "Preview tabel PDF gagal diproses.",
        isLoading: false,
        pages: [],
      });
    }
  }, []);

  const resetPreview = useCallback(() => {
    setState({
      error: "",
      isLoading: false,
      pages: [],
    });
  }, []);

  return {
    ...state,
    loadPreview,
    resetPreview,
  };
}
