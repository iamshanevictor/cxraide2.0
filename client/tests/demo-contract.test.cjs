// Dependency-free tests of the public demo's Vue script.
// The small VM harness replaces imports only; it does not alter application code.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const quietConsole = { log() {}, warn() {}, error() {} };

function loadScript(file, globals = {}) {
  let source = fs.readFileSync(path.join(root, file), "utf8");
  if (file.endsWith(".vue")) {
    source = source.match(/<script>([\s\S]*?)<\/script>/)?.[1];
    assert.ok(source, "Vue component must have a plain script block");
  }
  source = source.replace(/^import .*;\s*$/gm, "");
  source = source.replace(/export default (instance|\{)/, "globalThis.result = $1");
  const context = vm.createContext({ console: quietConsole, ...globals });
  vm.runInContext(source, context, { filename: file });
  return context.result;
}

function demoHarness(overrides = {}) {
  const saved = new Map();
  const storageWrites = [];
  const downloads = [];
  const pdfExports = [];
  const simulationResults = loadScript("src/services/demoSimulation.js");
  let simulationCalls = 0;
  let objectNumber = 0;
  const urls = new Map();
  const URL = {
    createObjectURL(value) {
      const url = `blob:synthetic-${++objectNumber}`;
      urls.set(url, value);
      return url;
    },
    revokeObjectURL() {},
  };
  const document = {
    body: { appendChild() {} },
    createElement(name) {
      assert.equal(name, "a");
      return { click() { downloads.push(this); }, remove() {} };
    },
  };
  const localStorage = {
    getItem(key) { return saved.get(key) ?? null; },
    setItem(key, value) { storageWrites.push([key, value]); saved.set(key, value); },
    removeItem(key) { saved.delete(key); },
  };
  // A 400x200 image shown at half size, 10px from the left and 20px from the top.
  const rect = { left: 10, top: 20, width: 200, height: 100 };
  const component = loadScript("src/views/DemoWorkspaceView.vue", {
    UiCard: {}, UiButton: {}, UiBadge: {}, UiTooltip: {}, UiSkeleton: {},
    DemoSimulation: {
      createSimulatedFindings() {
        simulationCalls += 1;
        return simulationResults.createSimulatedFindings();
      },
    },
    demoSampleUrl: "/assets/cxraide-demo-sample.png",
    fetch: async (url) => ({
      ok: true,
      async blob() { return new Blob([url], { type: "image/png" }); },
    }),
    File: class TestFile extends Blob {
      constructor(parts, name, options) { super(parts, options); this.name = name; }
    },
    html2pdf: () => ({ from(element) { this.element = element; return this; }, set(options) { this.options = options; return this; }, async save() { pdfExports.push({ element: this.element, options: this.options }); } }),
    useToast: () => ({ addToast() {} }),
    URL, document, localStorage, Blob, Date,
    window: { addEventListener() {} },
    crypto: { randomUUID: () => `synthetic-box-${++objectNumber}` },
    ...overrides,
  });
  const view = Object.assign(component.data(), component.methods);
  view.$refs = { img: { naturalWidth: 400, naturalHeight: 200, getBoundingClientRect: () => ({ ...rect }) } };
  return { component, view, saved, storageWrites, downloads, urls, pdfExports, rect, simulationResults, get simulationCalls() { return simulationCalls; } };
}

function loadImage(view) {
  view.imageUrl = "blob:synthetic-image";
  view.imageFile = { name: "synthetic.png" };
  view.onImageLoad();
}
const pointer = (x, y) => ({ clientX: x, clientY: y, pointerId: 1, target: {}, currentTarget: {} });
function draw(view, from, to) {
  view.onPointerDown(pointer(...from));
  view.onPointerMove(pointer(...to));
  view.onPointerUp();
}

test("public demo exposes the research sample with visible simulation and diagnosis warnings", () => {
  const source = fs.readFileSync(path.join(root, "src/views/DemoWorkspaceView.vue"), "utf8");
  const template = source.match(/<template>([\s\S]*?)<\/template>/)?.[1];
  assert.ok(template);
  assert.match(template, /Load chest X-ray sample/);
  assert.match(template, /does not analyze the image/);
  assert.match(template, /RESEARCH DEMO · SIMULATED RESULTS · NOT FOR DIAGNOSIS/);
  assert.match(source, /NIH Chest X-rays Bbox/);
  assert.match(source, /VinBigData/);
  assert.match(source, /Show simulated findings/);
  assert.doesNotMatch(source, /type="file"|@drop|@dragover|triggerFile|loadFileFromDrop/);
  assert.doesNotMatch(source, /AI result|Expert annotation|confidence scores|\/api\/predict/i);
});

test("simulation is repeatable, carries no score, and uses valid 512px boxes", () => {
  const simulation = loadScript("src/services/demoSimulation.js");
  const first = simulation.createSimulatedFindings();
  const second = simulation.createSimulatedFindings();

  assert.deepEqual(first, second);
  assert.notStrictEqual(first.findings, second.findings);
  assert.equal(first.source, "browser-simulation");
  assert.equal(first.findings.length, 2);
  for (const finding of first.findings) {
    assert.equal(finding.source, "browser-simulation");
    assert.equal(Object.hasOwn(finding, "score"), false);
    const [x1, y1, x2, y2] = finding.box;
    assert.ok(x1 >= 0 && y1 >= 0 && x2 <= 512 && y2 <= 512);
    assert.ok(x2 > x1 && y2 > y1);
  }
});

test("annotations are stored in image pixels and keep their place when the view is resized", () => {
  const { view, rect } = demoHarness();
  loadImage(view);
  draw(view, [30, 40], [70, 65]);
  assert.deepEqual(
    [view.boxes[0].x, view.boxes[0].y, view.boxes[0].w, view.boxes[0].h],
    [40, 40, 80, 50],
  );
  const before = view.boxStyle(view.boxes[0]);
  rect.width = 100;
  rect.height = 50;
  assert.deepEqual(view.boxStyle(view.boxes[0]), before);
  assert.equal(before.left, "10%");
  assert.equal(before.width, "20%");
});

test("moving stays inside the image and deleting removes the annotation", () => {
  const { view } = demoHarness();
  loadImage(view);
  draw(view, [30, 40], [70, 65]);
  view.startMove(view.boxes[0], pointer(40, 50));
  view.onPointerMove(pointer(900, 900));
  view.onPointerUp();
  assert.deepEqual([view.boxes[0].x, view.boxes[0].y], [320, 150]);
  view.deleteBox(view.boxes[0].id);
  assert.equal(view.boxes.length, 0);
});

test("drawing while annotations are hidden shows them again", () => {
  const { view } = demoHarness();
  loadImage(view);
  view.showAnnotations = false;
  draw(view, [30, 40], [70, 65]);
  assert.equal(view.showAnnotations, true);
});

test("shortcuts ignore browser key combinations and form fields", () => {
  const { view } = demoHarness();
  view.onKeyDown({ key: "a", ctrlKey: true, target: {} });
  view.onKeyDown({ key: "e", target: { tagName: "SELECT" } });
  assert.deepEqual([view.showSimulated, view.showAnnotations], [true, true]);
  view.onKeyDown({ key: "a", target: {} });
  assert.equal(view.showSimulated, false);
});

test("sample loads once, shows simulation, and a failed load does not throw", async () => {
  const harness = demoHarness();
  const { view } = harness;
  await view.loadDemoSample();
  assert.equal(view.imageFile.name, "cxraide-demo-sample.png");
  view.onImageLoad();
  draw(view, [30, 40], [70, 65]);
  await view.loadDemoSample();
  assert.equal(view.boxes.length, 1, "loading again must not wipe annotations");

  view.runPrediction();
  assert.equal(harness.simulationCalls, 1);
  assert.equal(view.findingsSource, "browser-simulation");
  assert.equal(view.simulatedFindings.length, 2);

  const failing = demoHarness({ fetch: async () => ({ ok: false }) });
  await failing.view.loadDemoSample();
  assert.equal(failing.view.imageFile, null);
});

test("demo clears legacy image storage and keeps new images only in memory", () => {
  const { component, view, saved, storageWrites } = demoHarness();
  saved.set("cxraide_last_image", "data:image/png;base64,c3ludGhldGlj");
  saved.set("cxraide_last_image_name", "old-synthetic.png");
  component.mounted.call(view);
  assert.equal(saved.has("cxraide_last_image"), false);
  assert.equal(saved.has("cxraide_last_image_name"), false);

  view.loadFile({ name: "synthetic.png" });
  assert.equal(view.imageUrl.startsWith("blob:"), true);
  view.clearImage();
  assert.equal(view.imageFile, null);
  assert.deepEqual(storageWrites, []);
});

test("CSV exports annotations in image pixels with the image size", async () => {
  const { view, downloads, urls } = demoHarness();
  loadImage(view);
  view.imageFile = { name: 'synthetic,"sample.png' };
  draw(view, [30, 40], [72.4, 66.6]);
  view.runPrediction();
  view.exportCsv();
  assert.equal(downloads.length, 1);
  const csv = await urls.get(downloads[0].href).text();
  assert.equal(csv, '"image","label","x","y","width","height","image_width","image_height"\n"synthetic,""sample.png","Cardiomegaly","40","40","85","53","400","200"');
  assert.match(downloads[0].download, /^cxraide_annotations_\d{4}-\d{2}-\d{2}\.csv$/);
});

test("report is readable, labelled as simulated, and cleared when annotations change", async () => {
  const { view, pdfExports } = demoHarness();
  loadImage(view);
  view.runPrediction();
  draw(view, [30, 40], [70, 65]);
  view.generateReport();
  assert.match(view.reportHtml, /background: #ffffff/);
  assert.doesNotMatch(view.reportHtml, /var\(--(text|muted|border)/);
  assert.match(view.reportHtml, /Annotations: 1/);
  assert.match(view.reportHtml, /UTC[+-]\d{2}:\d{2}/);
  assert.match(view.reportHtml, /Result source: Browser simulation/);
  assert.match(view.reportHtml, /not generated by a trained model/i);
  assert.match(view.reportHtml, /Not for clinical diagnosis/);
  assert.doesNotMatch(view.reportHtml, /\d+% confidence/);

  view.$refs.reportEl = { innerHTML: view.reportHtml };
  await view.downloadPdf();
  assert.equal(pdfExports.length, 1);
  assert.equal(pdfExports[0].options.jsPDF.format, "a4");

  draw(view, [100, 40], [140, 65]);
  assert.equal(view.reportHtml, "", "adding an annotation must clear the old report");
  view.generateReport();
  view.deleteBox(view.boxes[0].id);
  assert.equal(view.reportHtml, "", "deleting an annotation must clear the old report");
});
