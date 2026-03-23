import type { ExportPayload } from "./types";

declare global {
  interface Window {
    econStudio?: {
      exportWidget: (payload: ExportPayload) => Promise<{ ok: boolean; message: string; folder?: string }>;
    };
  }
}

export {};