import { z } from "zod"
import type { tool as OpenCodeTool } from "@opencode-ai/plugin/tool"

export type { ToolDefinition } from "@opencode-ai/plugin/tool"

// Stands in for [OpenCodeTool] from [OpenCode](https://opencode.ai), which only hands the definition back and exposes [Zod](https://zod.dev) as `schema`, so packed installs run the audited [z] from ECC's own dependencies.
// The cast goes through `unknown` because the plugin's types are written against the older Zod it pins, which TypeScript treats as unrelated to this newer copy.
export const tool = Object.assign(<T>(definition: T): T => definition, {
  schema: z,
}) as unknown as typeof OpenCodeTool
