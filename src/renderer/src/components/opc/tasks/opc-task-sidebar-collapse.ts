export const OPC_TASK_SIDEBAR_COLLAPSE_STORAGE_KEY = 'orca.opc.taskSidebar.collapse.v1'

export function readOpcTaskSidebarCollapseOverrides(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(OPC_TASK_SIDEBAR_COLLAPSE_STORAGE_KEY)
    if (!raw) {
      return {}
    }
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return {}
    }
    const out: Record<string, boolean> = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'boolean') {
        out[key] = value
      }
    }
    return out
  } catch {
    return {}
  }
}

export function writeOpcTaskSidebarCollapseOverrides(
  overrides: Readonly<Record<string, boolean>>
): void {
  try {
    window.localStorage.setItem(OPC_TASK_SIDEBAR_COLLAPSE_STORAGE_KEY, JSON.stringify(overrides))
  } catch {
    // Best-effort persistence: storage may be unavailable or full.
  }
}

export function clearOpcTaskSidebarCollapseOverrides(): void {
  try {
    window.localStorage.removeItem(OPC_TASK_SIDEBAR_COLLAPSE_STORAGE_KEY)
  } catch {
    // Ignore cleanup errors in restricted environments.
  }
}

export function resolveCollapsibleOpen(
  overrides: Readonly<Record<string, boolean>>,
  key: string,
  defaultOpen: boolean
): boolean {
  return Object.hasOwn(overrides, key) ? Boolean(overrides[key]) : defaultOpen
}
