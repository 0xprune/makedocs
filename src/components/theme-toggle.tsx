"use client";

import { useState } from "react";
import { ToolIcon } from "@/components/tool-icon";

type ThemeMode = "light" | "dark";

const STORAGE_KEY = "lenieky-theme";

function applyTheme(theme: ThemeMode) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

export const themeInitializerScript = `
  (function () {
    try {
      var saved = localStorage.getItem("${STORAGE_KEY}");
      var systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      var theme = saved === "dark" || saved === "light" ? saved : (systemDark ? "dark" : "light");
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme;
    } catch (error) {}
  })();
`;

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof document === "undefined") {
      return "light";
    }

    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  });

  function handleToggle() {
    const next = theme === "dark" ? "light" : "dark";
    applyTheme(next);
    localStorage.setItem(STORAGE_KEY, next);
    setTheme(next);
  }

  return (
    <button
      aria-label="Toggle theme"
      aria-pressed={theme === "dark"}
      className={`themeToggle ${theme === "dark" ? "isDark" : "isLight"}`}
      onClick={handleToggle}
      type="button"
    >
      <ToolIcon className="themeIcon" name={theme === "dark" ? "sun" : "moon"} />
    </button>
  );
}
