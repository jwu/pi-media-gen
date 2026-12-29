import type { Theme } from "@earendil-works/pi-coding-agent"
import { replaceControlCharacters, Text, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui"
import { shortName } from "./preferences.ts"

type MediaTool = "image_gen" | "video_gen"

// Pi 先创建调用组件，再把同一工具行的结果写入共享 state。布局时才读取这份状态。
export function mediaCall<T>(current: () => T, draw: (row: T, width: number) => readonly string[]) {
  let cached: { width: number; row: T; lines: readonly string[] } | undefined
  return {
    invalidate() { cached = undefined },
    render(width: number) {
      if (width <= 0) return []
      const row = current()
      if (cached?.width === width && cached.row === row) return cached.lines
      const lines = draw(row, width)
      cached = { width, row, lines }
      return lines
    },
  }
}

export function displaySize(size?: string): string | undefined {
  return typeof size === "string" ? size.replace(/^(\d+)x(\d+)$/, "$1×$2") : undefined
}

interface Summary {
  tool: MediaTool
  status: string
  model?: string
  prompt?: string
  count?: string
  specs: (string | undefined)[]
}

export function compactMedia(summary: Summary, theme: Theme, width: number): string[] {
  const { tool, status, model, count } = summary
  const title = theme.fg("toolTitle", theme.bold(tool))
  const name = theme.fg("accent", typeof model === "string" && model ? replaceControlCharacters(shortName(model)) : "默认模型")
  const heading = `${title}  ${status}  ${name}`
  const full = count ? `${heading}  ·  ${count}` : heading
  const specs = summary.specs.filter((s): s is string => typeof s === "string" && !!s).map(replaceControlCharacters)
  if (!specs.length) specs.push("默认规格")
  let first = full
  if (visibleWidth(full) > width) {
    if (count) specs.unshift(count)
    first = heading
    // 长视频模型的版本号在末尾。窄屏优先把状态移至下一行。
    if (!count && visibleWidth(heading) > width) {
      first = `${title}  ${name}`
      specs.unshift(status)
    }
  }
  let line = ""
  for (const value of specs) {
    const next = line ? `${line} · ${value}` : `  ${value}`
    if (visibleWidth(next) <= width) line = next
  }
  const prompt = typeof summary.prompt === "string" ? summary.prompt.trim() : ""
  const preview = replaceControlCharacters(prompt.split(/[\r\n]/, 1)[0] ?? "").trim()
  const text = preview ? preview + (/[\r\n]/.test(prompt) ? "…" : "") : "等待提示词…"
  return [truncateToWidth(first, width, "…"), theme.fg("muted", line || "…"),
    theme.fg("toolOutput", truncateToWidth(`  ${text}`, width, "…"))]
}

export function expandedMedia(tool: MediaTool, prompt: string | undefined, params: string[], theme: Theme, width: number, status = "") {
  const lines = [theme.fg("toolTitle", theme.bold(tool)) + (status ? `  ${status}` : "")]
  if (typeof prompt === "string" && prompt.trim()) {
    for (const line of prompt.trim().split(/\r?\n/)) lines.push(theme.fg("toolOutput", replaceControlCharacters(line)))
  }
  if (params.length) {
    lines.push("")
    for (const param of params) lines.push(theme.fg("muted", `  ${replaceControlCharacters(param)}`))
  }
  return new Text(lines.join("\n"), 0, 0).render(width)
}
