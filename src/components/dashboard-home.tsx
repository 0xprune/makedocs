"use client";

import Link from "next/link";
import { ToolIcon } from "@/components/tool-icon";
import { toolCatalog } from "@/lib/tool-catalog";

const skippedCategories = new Set(["Utama"]);

export function DashboardHome() {
  const grouped = toolCatalog.reduce<Record<string, typeof toolCatalog>>((all, tool) => {
    if (skippedCategories.has(tool.category)) {
      return all;
    }

    all[tool.category] ??= [];
    all[tool.category].push(tool);
    return all;
  }, {});

  return (
    <div className="toolStack">
      <section className="panel dashboardRecentPanel">
        <div className="panelHeader compact">
          <div>
            <span className="panelLabel">Workspace</span>
            <h2 className="panelTitle">Pick a tool and go</h2>
          </div>
        </div>

        <div className="toolCategoryGrid">
          {Object.entries(grouped).map(([category, tools]) => (
            <article className="toolCategoryCard" key={category}>
              <div className="toolCategoryHeader">
                <h3>{category}</h3>
                <span>{tools.length}</span>
              </div>
              <div className="toolCategoryList">
                {tools.map((tool) =>
                  tool.status === "soon" ? (
                    <div className="toolCategoryItem isSoon" key={tool.title}>
                      <span className="toolCategoryBadge">
                        <ToolIcon className="toolSvg" name={tool.icon} />
                      </span>
                      <span className="toolCategoryCopy">
                        <strong>{tool.title}</strong>
                        <small>soon</small>
                      </span>
                    </div>
                  ) : (
                    <Link className="toolCategoryItem" href={tool.href} key={tool.href}>
                      <span className="toolCategoryBadge">
                        <ToolIcon className="toolSvg" name={tool.icon} />
                      </span>
                      <span className="toolCategoryCopy">
                        <strong>{tool.title}</strong>
                        <small>{tool.blurb}</small>
                      </span>
                    </Link>
                  ),
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
