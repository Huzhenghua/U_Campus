// 预加载脚本：向渲染进程暴露 sidecar 端口等最小信息。
// UI 通过 HTTP 直连本地 sidecar（127.0.0.1），不开放 Node 能力给页面。
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dsh', {
  getSidecarInfo: () => ipcRenderer.invoke('sidecar:info'),
  platform: process.platform,
});
