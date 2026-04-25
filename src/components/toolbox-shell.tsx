"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode, useEffect, useRef, useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { ToolIcon } from "@/components/tool-icon";
import { primaryTools } from "@/lib/tool-catalog";

type ToolboxShellProps = {
  eyebrow?: string;
  title?: string;
  description?: string;
  spotlight?: ReactNode;
  children: ReactNode;
};

export function ToolboxShell({ children }: ToolboxShellProps) {
  const pathname = usePathname();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const categoryGroups = primaryTools
    .filter((tool) => tool.href !== "/")
    .reduce<Record<string, typeof primaryTools>>((groups, tool) => {
      groups[tool.category] ??= [];
      groups[tool.category].push(tool);
      return groups;
    }, {});

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (!shellRef.current?.contains(event.target as Node)) {
        setOpenMenu(null);
        setMobileNavOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  return (
    <div className="toolboxFrame">
      <header className="topDock">
        <div className="shellInner topDockBar" ref={shellRef}>
          <Link className="brandChip" href="/">
            <span className="brandChipOrb" />
            <span className="brandChipStack">
              <strong className="brandChipWordmark">LENIEKY</strong>
              <small>Document tools</small>
            </span>
          </Link>

          <button
            aria-controls="top-navigation"
            aria-expanded={mobileNavOpen}
            className="mobileMenuToggle"
            onClick={() => setMobileNavOpen((current) => !current)}
            type="button"
          >
            <ToolIcon className="toolSvg" name={mobileNavOpen ? "close" : "menu"} />
            <span>{mobileNavOpen ? "Close menu" : "Open menu"}</span>
          </button>

          <div className={clsx("topNavWrap", mobileNavOpen && "isOpen")}>
            <nav className="topNav" id="top-navigation">
              {Object.entries(categoryGroups).map(([category, tools]) => {
                const isActive = tools.some((tool) => tool.href === pathname);
                const isOpen = openMenu === category;

                return (
                  <div
                    className={clsx("menuDropdown", (isActive || isOpen) && "active", isOpen && "isOpen")}
                    key={category}
                  >
                    <button
                      aria-controls={`menu-panel-${category}`}
                      aria-expanded={isOpen}
                      className="menuSummary"
                      onClick={() => setOpenMenu(isOpen ? null : category)}
                      type="button"
                    >
                      <span>{category}</span>
                      <small>{tools.length}</small>
                    </button>
                    <div className="menuPanel" id={`menu-panel-${category}`}>
                      {tools.map((tool) => (
                        <Link
                          className={clsx("menuItem", pathname === tool.href && "active")}
                          href={tool.href}
                          key={tool.href}
                          onClick={() => {
                            setOpenMenu(null);
                            setMobileNavOpen(false);
                          }}
                        >
                          <span className="dockIcon">
                            <ToolIcon className="toolSvg" name={tool.icon} />
                          </span>
                          <span className="menuCopy">
                            <strong>{tool.title}</strong>
                            <small>{tool.blurb}</small>
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              })}
            </nav>
          </div>

          <div className="dockMeta">
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="contentStage">
        <section className="pageContent">{children}</section>
        <footer className="siteFooter">
          <div className="siteFooterBrand">
            <strong>LENIEKY</strong>
            <span>Fast document workspace</span>
          </div>
          <div className="siteFooterCredit">made with ❤️ Eky</div>
        </footer>
      </div>
    </div>
  );
}
