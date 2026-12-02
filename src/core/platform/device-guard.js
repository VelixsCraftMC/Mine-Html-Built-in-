// Menyiapkan gaya halaman penuh layar. Dipakai di Android (sentuh) maupun desktop (keyboard + mouse).
export class DeviceGuard {
  static validate() {
    document.documentElement.style.cssText =
      "margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#000;-webkit-user-select:none;user-select:none;";
    document.body.style.cssText =
      "margin:0;padding:0;width:100%;height:100%;overflow:hidden;touch-action:none;";
    return true;
  }
}

// Perangkat punya layar sentuh? Berdasarkan kemampuan, bukan user-agent, jadi Chrome Android "mode desktop" tetap dianggap sentuh.
export function hasTouch() {
  return ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
}
