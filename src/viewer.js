const IMAGE_W = 2560;
const IMAGE_H = 1440;

export class PanZoom {
  constructor(viewport, stage, image) {
    this.viewport = viewport;
    this.stage = stage;
    this.image = image;
    this.scale = 1;
    this.fitScale = 1;
    this.minScale = 1;
    this.maxScale = 6;
    this.x = 0;
    this.y = 0;
    this.drawW = IMAGE_W;
    this.drawH = IMAGE_H;
    this.pointers = new Map();
    this.pinchStart = null;
    this.panning = false;
    this.bind();
  }

  bind() {
    this.viewport.addEventListener("wheel", (event) => this.onWheel(event), { passive: false });
    this.viewport.addEventListener("pointerdown", (event) => this.onPointerDown(event));
    this.viewport.addEventListener("pointermove", (event) => this.onPointerMove(event));
    this.viewport.addEventListener("pointerup", (event) => this.onPointerUp(event));
    this.viewport.addEventListener("pointercancel", (event) => this.onPointerUp(event));
    this.viewport.addEventListener("dblclick", (event) => this.onDoubleClick(event));
    window.addEventListener("resize", () => {
      if (!this.viewport.closest(".viewer")?.hidden) this.fit(false);
    });
  }

  setImageReady() {
    this.fit(true);
  }

  fit(resetScale = true) {
    const rect = this.viewport.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const previousFit = this.fitScale;
    const wasFitted = Math.abs(this.scale - previousFit) < 0.01;
    this.fitScale = Math.min(rect.width / IMAGE_W, rect.height / IMAGE_H);
    this.minScale = this.fitScale;
    this.maxScale = Math.max(2, this.fitScale * 4);
    if (resetScale || wasFitted) this.scale = this.fitScale;
    this.scale = clamp(this.scale, this.minScale, this.maxScale);
    this.measure();
    this.center();
    this.apply();
  }

  measure() {
    const dpr = window.devicePixelRatio || 1;
    this.drawW = Math.round(IMAGE_W * this.scale * dpr) / dpr;
    this.drawH = Math.round(IMAGE_H * this.scale * dpr) / dpr;
  }

  center() {
    const rect = this.viewport.getBoundingClientRect();
    this.x = (rect.width - this.drawW) / 2;
    this.y = (rect.height - this.drawH) / 2;
  }

  zoomBy(factor, originX, originY) {
    const rect = this.viewport.getBoundingClientRect();
    const cx = originX ?? rect.width / 2;
    const cy = originY ?? rect.height / 2;
    const next = clamp(this.scale * factor, this.minScale, this.maxScale);
    const imgX = (cx - this.x) / this.drawW;
    const imgY = (cy - this.y) / this.drawH;
    this.scale = next;
    this.measure();
    this.x = cx - imgX * this.drawW;
    this.y = cy - imgY * this.drawH;
    this.clampPan();
    this.apply();
  }

  zoomTo(targetScale, originX, originY) {
    const factor = targetScale / this.scale;
    this.zoomBy(factor, originX, originY);
  }

  zoomIn() {
    this.zoomBy(1.22);
  }

  zoomOut() {
    this.zoomBy(1 / 1.22);
  }

  reset() {
    this.fit(true);
  }

  onWheel(event) {
    event.preventDefault();
    const rect = this.viewport.getBoundingClientRect();
    const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    this.zoomBy(factor, event.clientX - rect.left, event.clientY - rect.top);
  }

  onPointerDown(event) {
    this.viewport.setPointerCapture(event.pointerId);
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.pointers.size === 1) {
      this.panning = this.scale > this.fitScale + 0.001;
      this.viewport.classList.toggle("is-panning", this.panning);
    }
    if (this.pointers.size === 2) {
      this.panning = false;
      this.pinchStart = this.pinchState();
    }
  }

  onPointerMove(event) {
    if (!this.pointers.has(event.pointerId)) return;
    const prev = this.pointers.get(event.pointerId);
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.pointers.size === 2 && this.pinchStart) {
      const now = this.pinchState();
      const rect = this.viewport.getBoundingClientRect();
      const factor = now.distance / this.pinchStart.distance;
      this.scale = clamp(this.pinchStart.scale * factor, this.minScale, this.maxScale);
      this.measure();
      const imgX = (this.pinchStart.cx - rect.left - this.pinchStart.x) / this.pinchStart.drawW;
      const imgY = (this.pinchStart.cy - rect.top - this.pinchStart.y) / this.pinchStart.drawH;
      this.x = now.cx - rect.left - imgX * this.drawW;
      this.y = now.cy - rect.top - imgY * this.drawH;
      this.clampPan();
      this.apply();
      return;
    }

    if (this.panning && this.pointers.size === 1) {
      this.x += event.clientX - prev.x;
      this.y += event.clientY - prev.y;
      this.clampPan();
      this.apply();
    }
  }

  onPointerUp(event) {
    this.pointers.delete(event.pointerId);
    if (this.pointers.size < 2) this.pinchStart = null;
    if (this.pointers.size === 0) {
      this.panning = false;
      this.viewport.classList.remove("is-panning");
    }
  }

  onDoubleClick(event) {
    const rect = this.viewport.getBoundingClientRect();
    if (this.scale > this.fitScale * 1.08) {
      this.reset();
      return;
    }
    const target = Math.min(this.maxScale, Math.max(1, this.fitScale * 2));
    this.zoomTo(target, event.clientX - rect.left, event.clientY - rect.top);
  }

  pinchState() {
    const pts = [...this.pointers.values()];
    const dx = pts[0].x - pts[1].x;
    const dy = pts[0].y - pts[1].y;
    return {
      distance: Math.hypot(dx, dy) || 1,
      cx: (pts[0].x + pts[1].x) / 2,
      cy: (pts[0].y + pts[1].y) / 2,
      scale: this.scale,
      drawW: this.drawW,
      drawH: this.drawH,
      x: this.x,
      y: this.y,
    };
  }

  clampPan() {
    const rect = this.viewport.getBoundingClientRect();
    if (this.drawW <= rect.width) this.x = (rect.width - this.drawW) / 2;
    else this.x = clamp(this.x, rect.width - this.drawW, 0);
    if (this.drawH <= rect.height) this.y = (rect.height - this.drawH) / 2;
    else this.y = clamp(this.y, rect.height - this.drawH, 0);
  }

  apply() {
    this.stage.style.width = `${this.drawW}px`;
    this.stage.style.height = `${this.drawH}px`;
    this.stage.style.transform = `translate(${Math.round(this.x)}px, ${Math.round(this.y)}px)`;
    this.image.style.width = `${this.drawW}px`;
    this.image.style.height = `${this.drawH}px`;
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
