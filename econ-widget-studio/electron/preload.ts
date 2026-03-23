import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("econStudio", {
  exportWidget: (payload: unknown) => ipcRenderer.invoke("export-widget", payload)
});