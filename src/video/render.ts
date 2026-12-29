import { formatSize, type Theme, type ToolDefinition } from "@earendil-works/pi-coding-agent"
import { replaceControlCharacters, Text, visibleWidth } from "@earendil-works/pi-tui"
import { compactMedia, displaySize, expandedMedia, mediaCall } from "../media-render.ts"
import type { VideoRequest } from "./runner.ts"

interface VideoRow {
  status?: string
  model?: string
  jobId?: string
  progress?: number
  bytes?: number
  paths?: string[]
  warnings?: string[]
  error?: string
}

function statusText(status: string | undefined, theme: Theme): string {
  switch (status) {
    case "queued": return theme.fg("warning", "○ 排队中")
    case "in_progress": return theme.fg("warning", "● 生成中")
    case "downloading": return theme.fg("accent", "↓ 下载中")
    case "completed": return theme.fg("success", "✓ 已完成")
    case "failed": return theme.fg("error", "! 失败")
    case "pending": return theme.fg("warning", "○ 待续查")
    case "resuming": return theme.fg("warning", "○ 续查中")
    default: return theme.fg("warning", "○ 准备中")
  }
}

function progressLine(percent: number, theme: Theme, width: number): string[] {
  const label = `${percent}%`
  const room = width - visibleWidth(label) - 3
  if (room < 4) return width >= visibleWidth(label) ? [label] : []
  const length = Math.min(20, room)
  const filled = Math.floor(length * percent / 100)
  return [`  ${theme.fg("accent", "━".repeat(filled))}${theme.fg("dim", "─".repeat(length - filled))} ${label}`]
}

export function renderVideoCall(args: VideoRequest, theme: Theme, context: { state?: { video?: VideoRow }; expanded: boolean }) {
  const state = context.state ?? {}
  return mediaCall(() => state.video, (row, width) => {
    const status = statusText(row?.status ?? (args.jobId ? "resuming" : undefined), theme)
    const model = row?.model ?? args.model
    const bytes = typeof row?.bytes === "number" ? formatSize(row.bytes) : undefined
    if (context.expanded) {
      const params = { model, size: args.size, duration: args.duration, format: "MP4", firstFrame: args.firstFrame,
        outputPath: args.outputPath, jobId: row?.jobId ?? args.jobId, bytes: row?.bytes }
      const fields = Object.entries(params).filter(([, value]) => value !== undefined).map(([key, value]) => `${key}: ${value}`)
      return expandedMedia("video_gen", args.prompt, fields, theme, width, status)
    }
    return compactMedia({
      tool: "video_gen", status, model: model ?? (args.jobId ? "原任务" : undefined),
      prompt: args.jobId ? "继续查询已有视频任务" : args.prompt,
      specs: [displaySize(args.size), args.duration ? `${args.duration}s` : undefined, "MP4",
        bytes ?? (args.firstFrame ? "首帧参考" : undefined)],
    }, theme, width)
  })
}

export const renderVideoResult: NonNullable<ToolDefinition["renderResult"]> = (result, options, theme, context) => {
  const details = result.details as VideoRow | undefined
  const failed = context.isError || !!details?.error
  const row = failed ? { ...details, status: "failed" } : details
  if (context.state) context.state.video = row
  const text = result.content.find(item => item.type === "text")?.text ?? ""
  if (!row || !context.state) return new Text(text, 0, 0)
  if (options.isPartial) {
    const percent = row.progress
    return {
      invalidate() {},
      render: width => row.status === "in_progress" && typeof percent === "number" && percent >= 0 && percent <= 100
        ? progressLine(percent, theme, width) : [],
    }
  }
  // 保留服务端错误、计费警告、任务 ID 和可直接使用的续查命令。
  if (failed || row.status !== "completed" || !row.paths?.[0]) {
    return new Text(theme.fg(failed ? "error" : "warning", text), 0, 0)
  }
  const lines = [theme.fg("toolOutput", `  └─ ${replaceControlCharacters(row.paths[0])}`)]
  for (const warning of row.warnings ?? []) lines.push(theme.fg("warning", warning))
  return new Text(lines.join("\n"), 0, 0)
}
