<template>
  <div class="page">
    <div class="container" style="padding: 18px 0 28px">
      <div class="page-head">
        <h1>
          Demo Workspace : <span class="highlight">Annotate + Explore + Report</span>
        </h1>
        <div class="subtitle">
          Keyboard: <span class="kbd">Ctrl+Z</span> undo, <span class="kbd">Del</span> delete, <span class="kbd">E</span> annotations, <span class="kbd">A</span> simulated findings
        </div>
      </div>

      <div class="grid">
        <!-- Left: image and controls -->
        <UiCard title="Image" subtitle="Use the sample or your own X-ray" class="panel">
          <div class="stack">
            <div class="row">
              <UiButton variant="secondary" icon="bi bi-image" :disabled="!!imageUrl" @click="loadDemoSample">
                Load chest X-ray sample
              </UiButton>
              <UiButton variant="primary" icon="bi bi-folder2-open" :disabled="!!imageUrl" @click="$refs.fileInput.click()">
                Open your X-ray
              </UiButton>
              <UiButton variant="ghost" icon="bi bi-trash" :disabled="!imageUrl" @click="clearImage">
                Clear
              </UiButton>
            </div>
            <input ref="fileInput" type="file" class="visually-hidden" accept="image/png,image/jpeg,image/webp" aria-label="Open your X-ray image" tabindex="-1" @change="onFileInput" />

            <div class="callout">
              <i class="bi bi-shield-lock" />
              <div>
                <div class="callout-title">Your image stays on your device</div>
                <div class="callout-text">It is not uploaded or saved. Do not open images that show a name, ID or other identifying details.</div>
              </div>
            </div>
            <div class="hint text-muted">PNG, JPEG or WebP. DICOM files are not supported. Your work is lost when you leave the page, so export it first.</div>

            <div class="hr" />

            <div class="field">
              <label for="annotation-label">Label for new annotations</label>
              <select id="annotation-label" v-model="selectedLabel">
                <option v-for="a in labels" :key="a" :value="a">{{ a }}</option>
              </select>
              <div class="hint text-muted">Drag on the image to draw a box. Drag a box to move it, or its corners to resize it.</div>
            </div>

            <div class="row">
              <UiButton variant="secondary" icon="bi bi-magic" :disabled="!isSample" @click="runPrediction">
                Show simulated findings
              </UiButton>
              <UiButton variant="secondary" icon="bi bi-download" :disabled="boxes.length === 0" @click="exportCsv">
                Export annotations (CSV)
              </UiButton>
            </div>
            <div class="hint text-muted">Simulated findings are preset examples for the sample only. It does not analyze the image.</div>

            <div class="toggles">
              <label class="toggle">
                <input type="checkbox" v-model="showAnnotations" />
                <span>Annotations</span>
              </label>
              <label class="toggle">
                <input type="checkbox" v-model="showSimulated" />
                <span>Simulated findings</span>
              </label>
            </div>

            <div class="hint text-muted">Sample sources: <a href="https://www.kaggle.com/datasets/huthayfahodeb/nih-chest-x-rays-bbox-version" target="_blank" rel="noopener noreferrer">NIH Chest X-rays Bbox</a> and <a href="https://www.kaggle.com/c/vinbigdata-chest-xray-abnormalities-detection" target="_blank" rel="noopener noreferrer">VinBigData</a>. NIH data provider: NIH Clinical Center. See the <a href="https://nihcc.app.box.com/v/ChestXray-NIHCC" target="_blank" rel="noopener noreferrer">NIH source</a> and <a href="https://openaccess.thecvf.com/content_cvpr_2017/papers/Wang_ChestX-ray8_Hospital-Scale_Chest_CVPR_2017_paper.pdf" target="_blank" rel="noopener noreferrer">Wang et al., CVPR 2017</a>.</div>
          </div>
        </UiCard>

        <!-- Center: viewer -->
        <UiCard title="Viewer" subtitle="Draw, move and resize boxes" class="viewer">
          <div @dragover.prevent @drop.prevent="onDrop">
            <AnnotationViewer
              :image-url="imageUrl"
              :is-sample="isSample"
              :image-size="imageSize"
              :boxes="boxes"
              :findings="simulatedFindings"
              :findings-space="findingsSpace"
              :selected-id="selectedBoxId"
              :label="selectedLabel"
              :show-annotations="showAnnotations"
              :show-simulated="showSimulated"
              :can-undo="history.past.length > 0"
              :can-redo="history.future.length > 0"
              @image-load="imageSize = $event"
              @image-error="onImageError"
              @add="addBox"
              @change="changeBox"
              @delete="deleteBox"
              @select="selectedBoxId = $event"
              @reveal="showAnnotations = true"
              @undo="undo"
              @redo="redo"
            />
          </div>
        </UiCard>

        <!-- Right: annotations, findings and report -->
        <UiCard title="Results & report" subtitle="Review and export" class="panel">
          <div class="stack">
            <UiCard title="Annotations" :subtitle="boxes.length + ' drawn'" :padded="false">
              <div class="list-wrap">
                <div v-if="boxes.length === 0" class="empty-mini text-muted">Nothing drawn yet.</div>
                <div v-else class="pred-list">
                  <div v-for="(box, idx) in boxes" :key="box.id" class="annotation-row" :class="{ selected: selectedBoxId === box.id }" @click="selectedBoxId = box.id">
                    <div class="dot" :style="{ background: colorFor(box.label) }" />
                    <select :value="box.label" :aria-label="'Label of annotation ' + (idx + 1)" @change="relabel(box.id, $event.target.value)" @focus="selectedBoxId = box.id">
                      <option v-for="a in labels" :key="a" :value="a">{{ a }}</option>
                    </select>
                    <button type="button" class="row-button" :aria-label="'Delete annotation ' + (idx + 1)" @click.stop="deleteBox(box.id)">
                      <i class="bi bi-trash" />
                    </button>
                    <div class="position text-muted">{{ describe(box) }}</div>
                  </div>
                </div>
              </div>
            </UiCard>

            <UiCard v-if="isSample" title="Simulated findings" subtitle="Preset examples, not model predictions" :padded="false">
              <div class="list-wrap">
                <div v-if="simulatedFindings.length === 0" class="empty-mini text-muted">Show simulated findings to populate results.</div>
                <div v-else class="pred-list">
                  <div v-for="(finding, idx) in simulatedFindings" :key="idx" class="pred">
                    <div class="pred-left">
                      <div class="dot" :style="{ background: colorFor(finding.class) }" />
                      <div class="pred-name">{{ finding.class }}</div>
                    </div>
                    <UiBadge variant="neutral">Preset example</UiBadge>
                  </div>
                </div>
              </div>
            </UiCard>

            <UiCard title="Report" subtitle="Structured template" :padded="false">
              <div class="report-controls">
                <UiButton variant="secondary" icon="bi bi-magic" :disabled="!canReport" @click="generateReport">
                  Generate report
                </UiButton>
                <UiButton variant="primary" icon="bi bi-file-earmark-pdf" :disabled="!reportHtml" @click="downloadPdf">
                  Download PDF
                </UiButton>
              </div>

              <div class="report" ref="reportEl">
                <div v-if="!reportHtml" class="empty-mini text-muted">Draw an annotation, then generate a report.</div>
                <div v-else v-html="reportHtml" />
              </div>
            </UiCard>
          </div>
        </UiCard>
      </div>
    </div>
  </div>
</template>

<script>
import UiCard from "@/ui/UiCard.vue";
import UiButton from "@/ui/UiButton.vue";
import UiBadge from "@/ui/UiBadge.vue";
import AnnotationViewer from "@/components/annotation/AnnotationViewer.vue";
import { LABELS, colorFor } from "@/annotation/labels";
import { emptyHistory, record, undo, redo } from "@/annotation/history";
import { localStamp, wholePixels, toCsv, buildReport } from "@/annotation/exports";
import DemoSimulation from "@/services/demoSimulation";
import demoSampleUrl from "@/assets/cxraide-demo-sample.png";
import html2pdf from "html2pdf.js";
import { useToast } from "@/ui/useToast";

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

function toast(variant, title, message) {
  useToast().addToast({ variant, title, message });
}

export default {
  name: "DemoWorkspaceView",
  components: { UiCard, UiButton, UiBadge, AnnotationViewer },
  data() {
    return {
      labels: LABELS,
      selectedLabel: LABELS[0],
      imageName: "",
      imageUrl: "",
      // Simulated findings are only ever shown on the bundled sample.
      isSample: false,
      // Natural pixel size of the loaded image; annotations are stored in these pixels.
      imageSize: { width: 0, height: 0 },

      simulatedFindings: [],
      findingsSpace: { width: 512, height: 512 },

      showAnnotations: true,
      showSimulated: true,

      boxes: [],
      history: emptyHistory(),
      selectedBoxId: null,

      reportHtml: "",
    };
  },
  computed: {
    canReport() {
      return this.boxes.length > 0 || this.simulatedFindings.length > 0;
    },
  },
  mounted() {
    this.clearLegacyImageStorage();
    window.addEventListener("keydown", this.onKeyDown);
    // A file dropped beside the viewer must not replace the page and lose the work.
    window.addEventListener("dragover", this.blockFileDrag);
    window.addEventListener("drop", this.blockFileDrag);
  },
  beforeUnmount() {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("dragover", this.blockFileDrag);
    window.removeEventListener("drop", this.blockFileDrag);
    this.releaseImage();
  },
  methods: {
    colorFor,
    describe(box) {
      const { x, y, w, h } = wholePixels(box);
      return "left " + x + ", top " + y + " · " + w + " × " + h + " px";
    },
    blockFileDrag(e) {
      e.preventDefault();
    },
    clearLegacyImageStorage() {
      try {
        localStorage.removeItem("cxraide_last_image");
        localStorage.removeItem("cxraide_last_image_name");
      } catch {
        // Browser storage may be disabled; the demo still works in memory.
      }
    },

    // The image lives only in this tab's memory. It is never uploaded or stored.
    showImage(file, isSample) {
      this.clearImage();
      this.imageName = file.name;
      this.isSample = isSample;
      this.imageUrl = URL.createObjectURL(file);
    },
    releaseImage() {
      if (this.imageUrl?.startsWith("blob:")) URL.revokeObjectURL(this.imageUrl);
    },
    clearImage() {
      this.releaseImage();
      this.imageName = "";
      this.imageUrl = "";
      this.isSample = false;
      this.imageSize = { width: 0, height: 0 };
      this.simulatedFindings = [];
      this.boxes = [];
      this.history = emptyHistory();
      this.selectedBoxId = null;
      this.reportHtml = "";
    },
    async loadDemoSample() {
      if (this.imageUrl) return;
      try {
        const response = await fetch(demoSampleUrl);
        if (!response.ok) throw new Error("Could not load the demo sample image.");
        const blob = await response.blob();
        this.showImage(new File([blob], "cxraide-demo-sample.png", { type: "image/png" }), true);
        toast("info", "Sample loaded", "Public research image");
      } catch (e) {
        toast("danger", "Sample failed to load", e?.message || "Please try again");
      }
    },
    openFile(file) {
      if (!file) return;
      if (this.imageUrl) {
        toast("warning", "An image is already open", "Clear it first, so your annotations are not lost by accident");
        return;
      }
      if (!IMAGE_TYPES.includes(file.type)) {
        toast("danger", "Cannot open this file", "Use a PNG, JPEG or WebP image");
        return;
      }
      this.showImage(file, false);
    },
    onFileInput(e) {
      this.openFile(e.target.files?.[0]);
      // Lets the same file be chosen again after Clear.
      e.target.value = "";
    },
    onDrop(e) {
      this.openFile(e.dataTransfer?.files?.[0]);
    },
    onImageError() {
      this.clearImage();
      toast("danger", "Cannot open this file", "The image could not be read");
    },

    // Every change to the annotations goes through here, so it can be undone.
    setBoxes(boxes) {
      this.history = record(this.history, this.boxes);
      this.boxes = boxes;
      this.reportHtml = "";
    },
    addBox(box) {
      const id = crypto?.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random());
      this.setBoxes([...this.boxes, { ...box, id }]);
      this.selectedBoxId = id;
    },
    changeBox(changed) {
      this.setBoxes(this.boxes.map((box) => (box.id === changed.id ? changed : box)));
    },
    relabel(id, label) {
      this.setBoxes(this.boxes.map((box) => (box.id === id ? { ...box, label } : box)));
    },
    deleteBox(id) {
      if (!this.boxes.some((box) => box.id === id)) return;
      this.setBoxes(this.boxes.filter((box) => box.id !== id));
      if (this.selectedBoxId === id) this.selectedBoxId = null;
    },
    restore(step) {
      if (!step) return;
      this.boxes = step.boxes;
      this.history = step.history;
      this.reportHtml = "";
      if (!this.boxes.some((box) => box.id === this.selectedBoxId)) this.selectedBoxId = null;
    },
    undo() {
      this.restore(undo(this.history, this.boxes));
    },
    redo() {
      this.restore(redo(this.history, this.boxes));
    },

    runPrediction() {
      if (!this.isSample) return;
      const res = DemoSimulation.createSimulatedFindings();
      this.simulatedFindings = res.findings;
      this.findingsSpace = res.imageSize;
      this.reportHtml = "";
      toast("info", "Simulated findings shown", res.findings.length + " preset findings");
    },

    exportCsv() {
      if (this.boxes.length === 0) return;
      const csv = toCsv(this.imageName || "image", this.imageSize, this.boxes);
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "cxraide_annotations_" + localStamp(new Date()).date + ".csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast("success", "Exported", "CSV downloaded");
    },

    generateReport() {
      if (!this.canReport) return;
      this.reportHtml = buildReport({
        ...localStamp(new Date()),
        isSample: this.isSample,
        findings: this.simulatedFindings,
        boxes: this.boxes,
      });
      toast("success", "Report generated", "Ready to export as PDF");
    },

    async downloadPdf() {
      const el = this.$refs.reportEl;
      if (!el) return;
      try {
        const options = {
          margin: 10,
          filename: "CXRaide_Report_" + localStamp(new Date()).date + ".pdf",
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        };
        await html2pdf().from(el).set(options).save();
        toast("success", "Downloaded", "PDF report saved");
      } catch (e) {
        toast("danger", "PDF failed", e?.message || "Unable to generate PDF");
      }
    },

    onKeyDown(e) {
      // Leave form typing alone.
      if (["INPUT", "SELECT", "TEXTAREA"].includes(e.target?.tagName)) return;
      const key = e.key.toLowerCase();

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const isRedo = key === "y" || (key === "z" && e.shiftKey);
        if (!isRedo && key !== "z") return;
        e.preventDefault();
        if (isRedo) this.redo();
        else this.undo();
        return;
      }
      if (e.altKey) return;

      if (key === "e") this.showAnnotations = !this.showAnnotations;
      if (key === "a") this.showSimulated = !this.showSimulated;
      if ((key === "delete" || key === "backspace") && this.selectedBoxId) this.deleteBox(this.selectedBoxId);
    },
  },
};
</script>

<style scoped>
.page { min-height: 100vh; background: var(--bg); }

.page-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  padding: 6px 2px 0;
}

.page-head h1 {
  margin: 0;
  font-size: 18px;
  font-weight: 800;
  color: var(--text);
  letter-spacing: -0.01em;
}

.subtitle {
  color: var(--text-2);
  font-size: 13px;
  white-space: nowrap;
}

@media (max-width: 980px) {
  .page-head { flex-direction: column; align-items: flex-start; }
  .subtitle { white-space: normal; }
}

.subtitle { margin-left: 6px; font-size: 11.5px; color: var(--muted); font-weight: 600; }

.grid {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr) 320px;
  gap: 10px;
  align-items: start;
}

@media (max-width: 1180px) {
  .grid { grid-template-columns: 1fr; }
}

.panel { position: sticky; top: 58px; max-height: calc(100vh - 66px); overflow-y: auto; }
@media (max-width: 1180px) { .panel { position: static; max-height: none; } }

.stack { display: grid; gap: 8px; }

.row { display: flex; gap: 6px; flex-wrap: wrap; }

.field label { display: block; font-size: 11px; font-weight: 800; color: var(--text); margin-bottom: 4px; }
.field select {
  width: 100%;
  padding: 7px 9px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
}

.hint { margin-top: 4px; font-size: 11px; }

.toggles {
  display: grid;
  gap: 6px;
  padding: 8px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface);
}

.toggle { display: flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 700; color: var(--text-2); }
.toggle input { width: 13px; height: 13px; }

.callout {
  display: grid;
  grid-template-columns: 16px 1fr;
  gap: 7px;
  align-items: start;
  padding: 8px;
  border-radius: 8px;
  border: 1px solid rgba(220,38,38,0.18);
  background: rgba(220,38,38,0.06);
  color: var(--text-2);
}

.callout-title { font-weight: 900; margin-bottom: 2px; color: var(--text); }
.callout-text { font-size: 11.5px; color: var(--text-2); }

.list-wrap { padding: 9px 10px; }
.empty-mini { padding: 6px 0; }

.pred-list { display: grid; gap: 6px; }
.pred {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  padding: 7px 8px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface);
}

.pred-left { display: flex; align-items: center; gap: 6px; }
.dot { width: 7px; height: 7px; border-radius: 999px; }
.pred-name { font-weight: 800; color: var(--text); }

.report-controls {
  padding: 9px 10px;
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--border);
}

.report { padding: 9px 10px; }
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.annotation-row {
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) auto;
  gap: 4px 8px;
  align-items: center;
  padding: 7px 8px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface);
}
.annotation-row.selected { border-color: var(--primary); }
.annotation-row select {
  width: 100%;
  padding: 4px 6px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
}
.annotation-row .position { grid-column: 2 / -1; font-size: 11px; }
.row-button {
  border: 1px solid var(--border);
  border-radius: 6px;
  background: transparent;
  color: var(--text);
  cursor: pointer;
  padding: 3px 7px;
}
</style>
