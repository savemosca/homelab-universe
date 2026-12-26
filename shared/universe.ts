/**
 * The contract between the collectors (server/) and every theme (src/themes/).
 * Themes only ever see this shape, never Kubernetes or vSphere objects.
 */

/** dormant = deliberately at zero replicas; unknown = nothing checks it. */
export type Status = 'healthy' | 'degraded' | 'down' | 'dormant' | 'unknown'
export type BodyKind = 'app' | 'node' | 'vm' | 'network' | 'device'

/** One replica of a body: a pod for an app. */
export interface Moon {
  id: string
  name: string
  status: Status
  /** Body id of the Kubernetes node it runs on, when known. */
  nodeId?: string
  restarts: number
  /** ISO timestamp of the latest container restart, when known. */
  lastRestart?: string
  cpuCores?: number
  memoryBytes?: number
  /** Memory that Kubernetes keeps for it, used or not. */
  requestBytes?: number
}

export interface Volume {
  name: string
  capacityBytes?: number
  /** Where the bytes are: a share path, or the storage class. */
  source?: string
  /** True when more than one body mounts the same claim. */
  shared: boolean
}

export interface Schedule {
  name: string
  cron: string
  suspended: boolean
  /** ISO timestamps. */
  lastRun?: string
  lastSuccess?: string
}

export interface Body {
  id: string
  systemId: string
  kind: BodyKind
  name: string
  description?: string
  status: Status
  /** One plain sentence saying why the status is not healthy. */
  statusReason?: string
  /** Same-origin URL of an icon image. */
  icon?: string
  /** For a part of a product, whose icon it carries: a small picture of what this part does. */
  badge?: string
  /** Where the user opens it. */
  url?: string
  namespace?: string
  replicas?: { ready: number; desired: number }
  cpuCores?: number
  memoryBytes?: number
  /** 0..1, only for bodies with a known capacity (nodes). */
  cpuRatio?: number
  memoryRatio?: number
  memoryCapacityBytes?: number
  /** Of a node: memory reserved by all its pods together. */
  reservedBytes?: number
  /** A node that ordinary apps cannot move to. */
  tainted?: boolean
  /** Runs one copy on every node (a DaemonSet), so it never moves. */
  perNode?: boolean
  /** Nodes that may run it, when these are not just the ones without a taint. */
  hosts?: string[]
  /** Two copies never share a node. */
  spread?: boolean
  /** Body id of the gateway that carries its address. */
  via?: string
  /** Its address is published to the internet. */
  reach?: 'internet'
  restarts: number
  /** ISO timestamp. */
  createdAt?: string
  moons: Moon[]
  volumes: Volume[]
  schedules: Schedule[]
  /** Who is connected to a network or a network device. */
  traffic?: Traffic
  /** Extra label/value pairs, shown as they are. */
  facts: { label: string; value: string }[]
}

/** `bytesPerSecond` counts both ways together. */
export interface Traffic { clients: number; wireless: number; bytesPerSecond: number }

export interface System {
  id: string
  name: string
  tagline: string
  /** Hex colour hint; a theme may ignore it. */
  color: string
  bodies: Body[]
}

export type LinkKind = 'runs-on' | 'shares-storage' | 'depends-on'

export interface Link {
  from: string
  to: string
  kind: LinkKind
  label?: string
  /** Seen in the settings of an app, not declared by anybody: it calls the other, but may work without it. */
  found?: boolean
}

/** Health of one collector, so the UI can say what is missing and why. */
export interface SourceState {
  id: string
  name: string
  ok: boolean
  message?: string
}

export interface Universe {
  title: string
  mode: 'live' | 'demo'
  generatedAt: string
  systems: System[]
  links: Link[]
  sources: SourceState[]
}
