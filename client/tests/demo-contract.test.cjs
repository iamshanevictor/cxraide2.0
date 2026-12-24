// Dependency-free tests of the public demo. Vue component scripts run in a small VM harness that
// replaces their imports; the annotation modules are the real ones.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const quietConsole = { log() {}, warn() {}, error() {} };

// The annotation modules import nothing, so they load straight from their source.
const loadModule = (file) => import(`data:text/javascript,${encodeURIComponent(read(file))}`);
let geometry;
let history;
let labels;
let exporting;
test.before(async () => {
  [geometry, history, labels, exporting] = await Promise.all(
    ["geometry", "history", "labels", "exports"].map((name) => loadModule(`src/annotation/${name}.js`)),
  );
});

function loadScript(file, globals = {}) {
  let source = read(file);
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

function instantiate(component, base) {
  const instance = Object.assign(base, component.data(), component.methods);
  for (const [name, getter] of Object.entries(component.computed || {})) {
    Object.defineProperty(instance, name, { get: getter.bind(instance) });
  }
  return instance;
}

function demoHarness(overrides = {}) {
  const saved = new Map();
  const storageWrites = [];
  const downloads = [];
  const pdfExports = [];
  const toasts = [];
  const requests = [];
  const simulation = loadScript("src/services/demoSimulation.js");
  let objectNumber = 0;
  const urls = new Map();
  const URL = {
    createObjectURL(value) {
      const url = `blob:synthetic-${++objectNumber}`;
      urls.set(url, value);
      return url;
    },
    revokeObjectURL(url) { urls.delete(url); },
  };
  const document = {
    body: { appendChild() {} },
    createElement(name) {
      assert.equal(name, "a");
      return { click() { downloads.push({ link: this, file: urls.get(this.href) }); }, remove() {} };
    },
  };
  const localStorage = {
    getItem(key) { return saved.get(key) ?? null; },
    setItem(key, value) { storageWrites.push([key, value]); saved.set(key, value); },
    removeItem(key) { saved.delete(key); },
  };
  const component = loadScript("src/views/DemoWorkspaceView.vue", {
    UiCard: {}, UiButton: {}, UiBadge: {}, AnnotationViewer: {},
    ...labels, ...history, ...exporting,
    DemoSimulation: simulation,
    demoSampleUrl: "/assets/cxraide-demo-sample.png",
    fetch: async (url) => {
      requests.push(url);
      return { ok: true, async blob() { return new Blob([url], { type: "image/png" }); } };
    },
    File: class TestFile extends Blob {
      constructor(parts, name, options) { super(parts, options); this.name = name; }
    },
    html2pdf: () => ({ from(element) { this.element = element; return this; }, set(options) { this.options = options; return this; }, async save() { pdfExports.push({ element: this.element, options: this.options }); } }),
    useToast: () => ({ addToast(toast) { toasts.push(toast); } }),
    URL, document, localStorage, Blob, Date,
    window: { addEventListener() {}, removeEventListener() {} },
    crypto: { randomUUID: () => `synthetic-box-${++objectNumber}` },
    ...overrides,
  });
  const view = instantiate(component, {});
  view.$refs = {};
  return { component, view, saved, storageWrites, downloads, urls, pdfExports, toasts, requests };
}

// A 400x200 image shown at half size, 10px from the left and 20px from the top.
function viewerHarness() {
  const component = loadScript("src/components/annotation/AnnotationViewer.vue", { ...geometry, ...labels });
  const rect = { left: 10, top: 20, width: 200, height: 100 };
  const emitted = [];
  const viewer = instantiate(component, {
    imageSize: { width: 400, height: 200 },
    boxes: [],
    findings: [],
    findingsSpace: { width: 512, height: 512 },
    label: "Cardiomegaly",
  });
  viewer.$emit = (name, value) => emitted.push([name, value]);
  viewer.$refs = {
    img: { getBoundingClientRect: () => ({ ...rect }) },
    wrap: {},
    scroller: { scrollLeft: 0, scrollTop: 0 },
  };
  const last = (name) => emitted.filter(([event]) => event === name).at(-1)?.[1];
  return { viewer, rect, emitted, last };
}

const pointer = (x, y) => ({ clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: "mouse" });
function drag(viewer, begin, to) {
  begin();
  viewer.onPointerMove(pointer(...to));
  viewer.onPointerUp();
}
// Spread into a plain array, so boxes made inside the VM compare by value.
const sides = (box) => [box.x, box.y, box.w, box.h];
const image = (name, type = "image/png") => Object.assign(new Blob(["synthetic"], { type }), { name });
const box = (extra) => ({ x: 40, y: 40, w: 80, h: 50, label: "Cardiomegaly", ...extra });

test("public demo offers the sample and local images, with visible warnings", () => {
  const view = read("src/views/DemoWorkspaceView.vue");
  const viewer = read("src/components/annotation/AnnotationViewer.vue");
  assert.match(view, /Load chest X-ray sample/);
  assert.match(view, /Open your X-ray/);
  assert.match(view, /It is not uploaded or saved/);
  assert.match(view, /Do not open images that show a name, ID or other identifying details/);
  assert.match(view, /does not analyze the image/);
  assert.match(viewer, /RESEARCH DEMO · SIMULATED RESULTS · NOT FOR DIAGNOSIS/);
  assert.match(viewer, /RESEARCH DEMO · NOT FOR DIAGNOSIS/);
  assert.match(view, /NIH Chest X-rays Bbox/);
  assert.match(view, /VinBigData/);
  for (const source of [view, viewer]) {
    assert.doesNotMatch(source, /AI result|Expert annotation|confidence scores|\/api\//i);
    assert.doesNotMatch(source, /XMLHttpRequest|sendBeacon|FormData|WebSocket/);
  }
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

test("moving and resizing stay inside the image", () => {
  const size = { width: 400, height: 200 };
  assert.deepEqual(sides(geometry.moveBy(box(), 900, -900, size)), [320, 0, 80, 50]);
  assert.deepEqual(sides(geometry.resizeTo(box(), "se", { x: 900, y: 900 }, size)), [40, 40, 360, 160]);
  assert.deepEqual(sides(geometry.resizeTo(box(), "nw", { x: 20, y: 30 }, size)), [20, 30, 100, 60]);
  // Dragging a corner past the opposite one flips the box.
  assert.deepEqual(sides(geometry.resizeTo(box(), "se", { x: 10, y: 20 }, size)), [10, 20, 30, 20]);
});

test("undo and redo step through changes, and a new change drops the redo steps", () => {
  const state = history.record(history.emptyHistory(), []);
  const back = history.undo(state, ["a"]);
  assert.deepEqual(back.boxes, []);
  const forward = history.redo(back.history, back.boxes);
  assert.deepEqual(forward.boxes, ["a"]);
  assert.equal(history.record(back.history, []).future.length, 0);
  assert.equal(history.undo(history.emptyHistory(), []), null);
  assert.equal(history.redo(history.emptyHistory(), []), null);
});

test("the viewer draws in image pixels, whatever size the image is shown at", () => {
  const { viewer, rect, last } = viewerHarness();
  drag(viewer, () => viewer.onPointerDown(pointer(30, 40)), [70, 65]);
  assert.deepEqual(sides(last("add")), [40, 40, 80, 50]);
  const style = viewer.boxStyle(last("add"));
  assert.equal(style.left, "10%");
  assert.equal(style.width, "20%");

  rect.width = 800;
  rect.height = 400;
  drag(viewer, () => viewer.onPointerDown(pointer(90, 100)), [250, 200]);
  assert.deepEqual(sides(last("add")), [40, 40, 80, 50]);
});

test("the viewer ignores clicks and reports finished moves and resizes once", () => {
  const { viewer, emitted, last } = viewerHarness();
  drag(viewer, () => viewer.onPointerDown(pointer(30, 40)), [32, 41]);
  assert.equal(emitted.some(([name]) => name === "add"), false);

  const existing = box({ id: "one" });
  viewer.boxes = [existing];
  drag(viewer, () => viewer.startMove(existing, pointer(40, 50)), [50, 55]);
  assert.deepEqual(sides(last("change")), [60, 50, 80, 50]);
  drag(viewer, () => viewer.startResize(existing, "se", pointer(70, 65)), [110, 70]);
  assert.deepEqual(sides(last("change")), [40, 40, 160, 60]);

  const changes = emitted.filter(([name]) => name === "change").length;
  drag(viewer, () => viewer.startMove(existing, pointer(40, 50)), [40, 50]);
  drag(viewer, () => viewer.startResize(existing, "se", pointer(70, 65)), [31, 41]);
  assert.equal(emitted.filter(([name]) => name === "change").length, changes);
});

test("pan mode scrolls the image instead of drawing", () => {
  const { viewer, emitted } = viewerHarness();
  viewer.panMode = true;
  drag(viewer, () => viewer.onPointerDown(pointer(100, 80)), [60, 70]);
  assert.deepEqual([viewer.$refs.scroller.scrollLeft, viewer.$refs.scroller.scrollTop], [40, 10]);
  assert.equal(emitted.length, 0);
});

test("annotations can be added, relabelled, deleted, undone and redone", () => {
  const { view } = demoHarness();
  view.addBox(box());
  view.addBox(box({ x: 200 }));
  const [first, second] = view.boxes;
  view.relabel(first.id, "Pneumothorax");
  view.deleteBox(second.id);
  assert.equal(view.boxes.map((b) => b.label).join(), "Pneumothorax");
  assert.equal(view.selectedBoxId, null);

  view.undo();
  assert.equal(view.boxes.length, 2);
  view.undo();
  assert.equal(view.boxes[0].label, "Cardiomegaly");
  view.redo();
  assert.equal(view.boxes[0].label, "Pneumothorax");

  view.clearImage();
  view.undo();
  assert.equal(view.boxes.length, 0, "clearing must not leave old annotations to undo");
});

test("shortcuts undo and redo, and ignore browser combinations and form fields", () => {
  const { view } = demoHarness();
  let prevented = 0;
  const press = (key, extra = {}) => view.onKeyDown({ key, target: {}, preventDefault: () => { prevented += 1; }, ...extra });
  view.addBox(box());

  press("a", { ctrlKey: true });
  press("e", { target: { tagName: "SELECT" } });
  assert.deepEqual([view.showSimulated, view.showAnnotations, prevented], [true, true, 0]);
  press("z", { ctrlKey: true });
  assert.equal(view.boxes.length, 0);
  press("Z", { metaKey: true, shiftKey: true });
  assert.equal(view.boxes.length, 1);
  press("a");
  assert.equal(view.showSimulated, false);
  view.selectedBoxId = view.boxes[0].id;
  press("Delete");
  assert.equal(view.boxes.length, 0);
});

test("a visitor's image stays in memory and gets no simulated findings", () => {
  const { view, storageWrites, requests, urls, toasts } = demoHarness();
  view.openFile(image("synthetic.png"));
  assert.equal(view.imageName, "synthetic.png");
  assert.equal(view.isSample, false);
  view.runPrediction();
  assert.equal(view.simulatedFindings.length, 0);

  view.addBox(box());
  view.openFile(image("other.png"));
  assert.equal(view.imageName, "synthetic.png", "a second file must not replace work in progress");
  assert.equal(view.boxes.length, 1);

  view.clearImage();
  view.openFile(image("scan.dcm", "application/dicom"));
  assert.equal(view.imageUrl, "");
  assert.equal(toasts.at(-1).variant, "danger");
  assert.equal(urls.size, 0, "object URLs must be released");
  assert.equal(requests.length + storageWrites.length, 0);
});

test("sample loads once, shows simulation, and a failed load does not throw", async () => {
  const { view } = demoHarness();
  await view.loadDemoSample();
  assert.equal(view.imageName, "cxraide-demo-sample.png");
  assert.equal(view.isSample, true);
  view.addBox(box());
  await view.loadDemoSample();
  assert.equal(view.boxes.length, 1, "loading again must not wipe annotations");
  view.runPrediction();
  assert.equal(view.simulatedFindings.length, 2);

  const failing = demoHarness({ fetch: async () => ({ ok: false }) });
  await failing.view.loadDemoSample();
  assert.equal(failing.view.imageUrl, "");
});

test("demo clears legacy image storage", () => {
  const { component, view, saved, storageWrites } = demoHarness();
  saved.set("cxraide_last_image", "data:image/png;base64,c3ludGhldGlj");
  saved.set("cxraide_last_image_name", "old-synthetic.png");
  component.mounted.call(view);
  assert.equal(saved.size, 0);
  assert.equal(storageWrites.length, 0);
});

test("CSV exports annotations in image pixels with the image size", async () => {
  const { view, downloads } = demoHarness();
  view.imageName = 'synthetic,"sample.png';
  view.imageSize = { width: 400, height: 200 };
  view.addBox(box({ w: 84.8, h: 53.2 }));
  view.exportCsv();
  assert.equal(await downloads[0].file.text(), '"image","label","x","y","width","height","image_width","image_height"\n"synthetic,""sample.png","Cardiomegaly","40","40","85","53","400","200"');
  assert.match(downloads[0].link.download, /^cxraide_annotations_\d{4}-\d{2}-\d{2}\.csv$/);
  // A spreadsheet must not run a file name as a formula.
  assert.match(exporting.toCsv("=1+1.png", view.imageSize, [box()]), /"'=1\+1\.png"/);
});

test("report lists annotations, separates simulated findings, and clears on any change", async () => {
  const { view, pdfExports } = demoHarness();
  view.generateReport();
  assert.equal(view.reportHtml, "", "nothing to report yet");

  await view.loadDemoSample();
  view.imageSize = { width: 400, height: 200 };
  view.addBox(box());
  view.generateReport();
  assert.match(view.reportHtml, /background: #ffffff/);
  assert.doesNotMatch(view.reportHtml, /var\(--(text|muted|border)/);
  assert.match(view.reportHtml, /Annotations: 1/);
  assert.match(view.reportHtml, /1\. Cardiomegaly: left 40, top 40, 80 × 50 px/);
  assert.match(view.reportHtml, /UTC[+-]\d{2}:\d{2}/);
  assert.match(view.reportHtml, /Source: Manual annotations</);
  assert.doesNotMatch(view.reportHtml, /Simulated findings/);
  assert.match(view.reportHtml, /Not for clinical diagnosis/);

  view.runPrediction();
  assert.equal(view.reportHtml, "");
  view.generateReport();
  assert.match(view.reportHtml, /Manual annotations and browser simulation/);
  assert.match(view.reportHtml, /not generated by a trained model/i);
  assert.doesNotMatch(view.reportHtml, /\d+% confidence/);

  view.$refs.reportEl = { innerHTML: view.reportHtml };
  await view.downloadPdf();
  assert.equal(pdfExports[0].options.jsPDF.format, "a4");

  const changes = [
    () => view.addBox(box()),
    () => view.relabel(view.boxes[0].id, "Atelectasis"),
    () => view.undo(),
    () => view.deleteBox(view.boxes[0].id),
  ];
  for (const change of changes) {
    view.generateReport();
    change();
    assert.equal(view.reportHtml, "");
  }
});

test("a report on a visitor's image leaves out the file name and the sample's sources", () => {
  const { view } = demoHarness();
  view.openFile(image("<b>Jane Doe</b>.png"));
  view.addBox(box());
  view.generateReport();
  assert.doesNotMatch(view.reportHtml, /Jane Doe|VinBigData/);
  assert.match(view.reportHtml, /No model analyzed it/);
});
