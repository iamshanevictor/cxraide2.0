<template>
  <div class="viewer-root">
    <div class="toolbar" role="toolbar" aria-label="Annotation tools">
      <button type="button" class="tool" :disabled="!canUndo" title="Undo (Ctrl+Z)" aria-label="Undo" @click="$emit('undo')">
        <i class="bi bi-arrow-counterclockwise" />
      </button>
      <button type="button" class="tool" :disabled="!canRedo" title="Redo (Ctrl+Y)" aria-label="Redo" @click="$emit('redo')">
        <i class="bi bi-arrow-clockwise" />
      </button>
      <span class="divider" />
      <button type="button" class="tool" :disabled="!imageUrl || zoom <= 1" title="Zoom out" aria-label="Zoom out" @click="setZoom(zoom - 0.5)">
        <i class="bi bi-zoom-out" />
      </button>
      <button type="button" class="tool level" :disabled="!imageUrl" title="Fit to width" @click="setZoom(1)">
        {{ Math.round(zoom * 100) }}%
      </button>
      <button type="button" class="tool" :disabled="!imageUrl || zoom >= 4" title="Zoom in" aria-label="Zoom in" @click="setZoom(zoom + 0.5)">
        <i class="bi bi-zoom-in" />
      </button>
      <button type="button" class="tool" :class="{ active: panMode }" :disabled="!imageUrl || zoom <= 1" :aria-pressed="panMode" title="Move around the image" @click="panMode = !panMode">
        <i class="bi bi-arrows-move" /> Pan
      </button>
    </div>

    <div v-if="!imageUrl" class="empty">
      <i class="bi bi-image" />
      <div class="empty-title">No image loaded</div>
      <div class="text-muted">Load the sample, open your own X-ray, or drop one here</div>
    </div>

    <div v-else ref="scroller" class="scroller" :class="{ zoomed: zoom > 1 }">
      <div
        ref="wrap"
        class="image-wrap"
        :class="{ panning: panMode }"
        :style="{ width: `${zoom * 100}%` }"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="cancelGesture"
      >
        <img
          ref="img"
          :src="imageUrl"
          class="img"
          :alt="isSample ? 'Public chest X-ray sample for annotation demonstration' : 'Your image, shown only in this browser'"
          draggable="false"
          @load="onImageLoad"
          @error="$emit('image-error')"
        />
        <div v-if="isSample" class="demo-watermark">RESEARCH DEMO · SIMULATED RESULTS · NOT FOR DIAGNOSIS</div>
        <div v-else class="corner-note">RESEARCH DEMO · NOT FOR DIAGNOSIS</div>

        <template v-if="showAnnotations">
          <div
            v-for="box in shownBoxes"
            :key="box.id"
            class="box annotation"
            :class="{ selected: selectedId === box.id }"
            :style="boxStyle(box)"
            :title="box.label"
            @pointerdown.stop="startMove(box, $event)"
          >
            <div class="tag" :style="{ background: colorFor(box.label) }">{{ box.label }}</div>
            <template v-if="selectedId === box.id">
              <span v-for="corner in corners" :key="corner" class="handle" :class="corner" @pointerdown.stop="startResize(box, corner, $event)" />
              <button class="del" type="button" title="Delete" aria-label="Delete annotation" @pointerdown.stop @click.stop="$emit('delete', box.id)">
                <i class="bi bi-x" />
              </button>
            </template>
          </div>
        </template>

        <template v-if="showSimulated">
          <div
            v-for="(finding, idx) in findings"
            :key="`finding-${idx}`"
            class="box simulated"
            :style="findingStyle(finding)"
            :title="`Simulated finding: ${finding.class}`"
          >
            <div class="tag" :style="{ background: colorFor(finding.class) }">{{ finding.class }} · Simulated</div>
          </div>
        </template>

        <div v-if="draft" class="box draft" :style="boxStyle(draft)">
          <div class="tag" :style="{ background: colorFor(draft.label) }">{{ draft.label }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { clamp, percent, boxFromPoints, moveBy, resizeTo } from "@/annotation/geometry";
import { colorFor } from "@/annotation/labels";

export default {
  name: "AnnotationViewer",
  props: {
    imageUrl: { type: String, default: "" },
    isSample: { type: Boolean, default: false },
    imageSize: { type: Object, required: true },
    boxes: { type: Array, required: true },
    findings: { type: Array, required: true },
    findingsSpace: { type: Object, required: true },
    selectedId: { type: String, default: null },
    label: { type: String, required: true },
    showAnnotations: { type: Boolean, default: true },
    showSimulated: { type: Boolean, default: true },
    canUndo: { type: Boolean, default: false },
    canRedo: { type: Boolean, default: false },
  },
  emits: ["image-load", "image-error", "add", "change", "delete", "select", "reveal", "undo", "redo"],
  data() {
    return {
      corners: ["nw", "ne", "sw", "se"],
      zoom: 1,
      panMode: false,
      // The drag in progress, if any.
      gesture: null,
      // The box as it looks mid-drag. The parent only hears about the finished result.
      preview: null,
    };
  },
  computed: {
    shownBoxes() {
      if (!this.preview || this.gesture?.type === "draw") return this.boxes;
      return this.boxes.map((box) => (box.id === this.preview.id ? this.preview : box));
    },
    draft() {
      return this.gesture?.type === "draw" ? this.preview : null;
    },
  },
  watch: {
    imageUrl() {
      this.zoom = 1;
      this.panMode = false;
      this.cancelGesture();
    },
  },
  methods: {
    colorFor,
    onImageLoad() {
      const img = this.$refs.img;
      this.$emit("image-load", { width: img.naturalWidth, height: img.naturalHeight });
    },

    // Screen position of a pointer event, converted to image pixels.
    toImagePoint(evt) {
      const rect = this.$refs.img.getBoundingClientRect();
      const { width, height } = this.imageSize;
      return {
        x: clamp(((evt.clientX - rect.left) * width) / rect.width, 0, width),
        y: clamp(((evt.clientY - rect.top) * height) / rect.height, 0, height),
      };
    },

    begin(gesture, evt) {
      this.gesture = gesture;
      this.$refs.wrap?.setPointerCapture?.(evt.pointerId);
    },

    canStart(evt) {
      return !!this.imageSize.width && !(evt.button > 0);
    },

    startPan(evt) {
      // Touch screens scroll by themselves in pan mode.
      if (evt.pointerType === "touch") return;
      const { scrollLeft, scrollTop } = this.$refs.scroller;
      this.begin({ type: "pan", x: evt.clientX, y: evt.clientY, scrollLeft, scrollTop }, evt);
    },

    onPointerDown(evt) {
      if (!this.canStart(evt)) return;
      if (this.panMode) return this.startPan(evt);

      // Drawing while annotations are hidden would create boxes nobody can see.
      this.$emit("reveal");
      this.$emit("select", null);
      const start = this.toImagePoint(evt);
      this.preview = { x: start.x, y: start.y, w: 0, h: 0, label: this.label };
      this.begin({ type: "draw", start }, evt);
    },

    startMove(box, evt) {
      if (!this.canStart(evt)) return;
      if (this.panMode) return this.startPan(evt);
      this.$emit("select", box.id);
      this.begin({ type: "move", box, start: this.toImagePoint(evt) }, evt);
    },

    startResize(box, corner, evt) {
      if (!this.canStart(evt) || this.panMode) return;
      this.begin({ type: "resize", box, corner }, evt);
    },

    onPointerMove(evt) {
      const gesture = this.gesture;
      if (!gesture) return;

      if (gesture.type === "pan") {
        this.$refs.scroller.scrollLeft = gesture.scrollLeft - (evt.clientX - gesture.x);
        this.$refs.scroller.scrollTop = gesture.scrollTop - (evt.clientY - gesture.y);
        return;
      }

      const point = this.toImagePoint(evt);
      if (gesture.type === "draw") {
        this.preview = { ...boxFromPoints(gesture.start, point), label: this.label };
      } else if (gesture.type === "move") {
        this.preview = moveBy(gesture.box, point.x - gesture.start.x, point.y - gesture.start.y, this.imageSize);
      } else {
        this.preview = resizeTo(gesture.box, gesture.corner, point, this.imageSize);
      }
    },

    onPointerUp() {
      const gesture = this.gesture;
      const box = this.preview;
      this.cancelGesture();
      if (!gesture || !box) return;

      // Ignore boxes under 6 screen pixels: a click, or a resize collapsed to nothing.
      const minSize = (6 * this.imageSize.width) / this.$refs.img.getBoundingClientRect().width;
      const tooSmall = box.w < minSize || box.h < minSize;

      if (gesture.type === "draw") {
        if (!tooSmall) this.$emit("add", box);
        return;
      }
      const before = gesture.box;
      const changed = ["x", "y", "w", "h"].some((key) => box[key] !== before[key]);
      if (changed && !(gesture.type === "resize" && tooSmall)) this.$emit("change", box);
    },

    cancelGesture() {
      this.gesture = null;
      this.preview = null;
    },

    async setZoom(next) {
      const zoom = clamp(next, 1, 4);
      const scroller = this.$refs.scroller;
      if (!scroller || zoom === this.zoom) return;

      // Keep the middle of the view in the middle.
      const middleX = (scroller.scrollLeft + scroller.clientWidth / 2) / scroller.scrollWidth;
      const middleY = (scroller.scrollTop + scroller.clientHeight / 2) / scroller.scrollHeight;
      this.zoom = zoom;
      if (zoom === 1) this.panMode = false;
      await this.$nextTick();
      scroller.scrollLeft = middleX * scroller.scrollWidth - scroller.clientWidth / 2;
      scroller.scrollTop = middleY * scroller.scrollHeight - scroller.clientHeight / 2;
    },

    boxStyle(box) {
      const { width, height } = this.imageSize;
      const color = colorFor(box.label);
      return {
        left: percent(box.x, width),
        top: percent(box.y, height),
        width: percent(box.w, width),
        height: percent(box.h, height),
        borderColor: color,
        backgroundColor: `${color}14`,
      };
    },

    findingStyle(finding) {
      // Simulated boxes use their own fixed reference space, not the image's pixels.
      const { width, height } = this.findingsSpace;
      const [x1, y1, x2, y2] = finding.box;
      const color = colorFor(finding.class);
      return {
        left: percent(x1, width),
        top: percent(y1, height),
        width: percent(x2 - x1, width),
        height: percent(y2 - y1, height),
        borderColor: color,
        backgroundColor: `${color}0f`,
      };
    },
  },
};
</script>

<style scoped>
.viewer-root { padding: 6px; }

.toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-bottom: 6px; }
.tool {
  min-width: 34px;
  height: 32px;
  padding: 0 8px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  cursor: pointer;
}
.tool:disabled { opacity: 0.45; cursor: not-allowed; }
.tool.active { background: var(--primary-soft); border-color: var(--primary); }
.tool.level { min-width: 58px; font-weight: 700; font-size: 12px; }
.divider { width: 1px; height: 20px; background: var(--border); margin: 0 4px; }

.empty {
  height: 480px;
  padding: 16px;
  text-align: center;
  border-radius: 8px;
  border: 1px dashed var(--border);
  background: var(--surface);
  display: grid;
  place-content: center;
  justify-items: center;
  color: var(--muted);
  gap: 4px;
}
.empty i { font-size: 22px; color: rgba(37,99,235,0.55); }
.empty-title { font-weight: 900; color: var(--text); }

.scroller { overflow: auto; border-radius: 8px; border: 1px solid var(--border); background: #0b1220; }
.scroller.zoomed { max-height: calc(100vh - 150px); }

.image-wrap { position: relative; overflow: hidden; touch-action: none; cursor: crosshair; user-select: none; }
.image-wrap.panning { touch-action: pan-x pan-y; cursor: grab; }

.img { display: block; width: 100%; height: auto; user-select: none; }

.demo-watermark {
  position: absolute;
  inset: 45% 4% auto;
  transform: rotate(-18deg);
  color: rgba(255,255,255,0.62);
  background: rgba(15,23,42,0.22);
  border-block: 2px solid rgba(255,255,255,0.28);
  padding: 7px 4px;
  text-align: center;
  font-size: clamp(11px, 2.2vw, 22px);
  font-weight: 900;
  letter-spacing: 0.08em;
  text-shadow: 0 1px 3px rgba(0,0,0,0.8);
  pointer-events: none;
  z-index: 2;
}

.corner-note {
  position: absolute;
  left: 8px;
  bottom: 8px;
  padding: 3px 7px;
  border-radius: 6px;
  background: rgba(15,23,42,0.7);
  color: #fff;
  font-size: 10.5px;
  font-weight: 800;
  pointer-events: none;
  z-index: 2;
}

.box { position: absolute; border: 2px solid; border-radius: 4px; }
.box.annotation { cursor: move; }
.box.annotation.selected { box-shadow: var(--ring); z-index: 3; }
.box.simulated { border-style: dashed; pointer-events: none; }
.box.draft { pointer-events: none; }
.image-wrap.panning .box.annotation { cursor: grab; }

.tag {
  position: absolute;
  left: 6px;
  top: -10px;
  padding: 2px 6px;
  border-radius: 999px;
  color: #fff;
  font-size: 10.5px;
  font-weight: 800;
  white-space: nowrap;
  box-shadow: var(--shadow-sm);
  pointer-events: none;
}

.handle {
  position: absolute;
  width: 12px;
  height: 12px;
  border-radius: 3px;
  background: #fff;
  border: 2px solid var(--primary);
}
.handle.nw { left: -7px; top: -7px; cursor: nwse-resize; }
.handle.ne { right: -7px; top: -7px; cursor: nesw-resize; }
.handle.sw { left: -7px; bottom: -7px; cursor: nesw-resize; }
.handle.se { right: -7px; bottom: -7px; cursor: nwse-resize; }

/* Finger-sized handles on touch screens. */
@media (pointer: coarse) {
  .box.selected .tag { top: -28px; }
  .handle { width: 20px; height: 20px; }
  .handle.nw { left: -11px; top: -11px; }
  .handle.ne { right: -11px; top: -11px; }
  .handle.sw { left: -11px; bottom: -11px; }
  .handle.se { right: -11px; bottom: -11px; }
}

.del {
  position: absolute;
  right: -10px;
  bottom: -30px;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  cursor: pointer;
  display: grid;
  place-items: center;
}
.del:hover { background: var(--surface-2); }
</style>
