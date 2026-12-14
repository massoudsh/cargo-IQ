const paths = {
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  plan: "M7 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0z M21 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0z M7 6h9a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h9",
  history: "M6 3h9l4 4v14H5V3h1z M14 3v5h5 M8 12h8 M8 16h8",
  pricing: "M3 6h18v13H3z M3 10h18 M7 15h4",
  insights: "M4 19h16 M6 15v-4 M12 15V5 M18 15V8",
  operations: "M5 6h14v14H5z M9 6V3h6v3 M9 13l2 2 4-4",
  "shipment-workspace": "M12 3 3 7l9 4 9-4-9-4z M3 7v10l9 4 9-4V7 M12 11v10",
  "control-tower": "M4 16a8 8 0 1 1 16 0 M3 19h18 M12 16l4-5 M12 5v2 M6 9l2 2",
  moon: "M20 15a8.5 8.5 0 0 1-11-11 8.5 8.5 0 1 0 11 11z",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1 1 M18 18l1 1 M5 19l1-1 M18 6l1-1",
  menu: "M4 6h16 M4 12h16 M4 18h16",
  arrow: "M20 12H4 M10 6l-6 6 6 6",
} as const;

export default function ConsoleIcon({ name }: { name: keyof typeof paths }) {
  return <svg className="console-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
