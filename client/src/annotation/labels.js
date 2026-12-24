const COLORS = Object.freeze({
  Cardiomegaly: "#ef4444",
  "Pleural effusion": "#22c55e",
  "Nodule/Mass": "#3b82f6",
  Infiltration: "#f59e0b",
  "Pleural thickening": "#8b5cf6",
  "Pulmonary fibrosis": "#ec4899",
  Consolidation: "#0ea5e9",
  Atelectasis: "#f97316",
  Pneumothorax: "#a855f7",
});

export const LABELS = Object.freeze(Object.keys(COLORS));

export function colorFor(label) {
  return COLORS[label] || "#3b82f6";
}
