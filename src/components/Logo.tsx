/** Pressure Point Procurement brand mark, traced from the supplied logo artwork. */
const MARK = [
  "M480.1,280.16c-4.03-7.04-8.43-13.02-14.29-18.41l-79.1-79.2-46.68-46.67-124.24,124.25-.05-85.2h66.87s57.41-57.43,57.41-57.43l57.35,57.35,13.26.1c30.29,1.13,58.6,16.27,75.92,41.12l1.79,2.67c13.49,20.1,18.5,44.49,14.67,68.47-1.82,11.4-4.7,22.17-8.99,32.76C491.32,305.45,487.24,292.6,480.1,280.16ZM269.59,187.93l-40.8-.04v40.86S269.59,187.93,269.59,187.93ZM491.21,273.24c.45-17.58-4.75-34.36-14.58-48.77-14.94-21.92-39.54-35.52-66.21-36.59l67.05,67.09C482.96,260.46,486.8,266.53,491.21,273.24Z",
  "M439.67,352.37c-17.64,18.43-47.31,18.2-64.85-.15l-97.94-98.12,63.15-63.22,99.64,99.46C455.98,307.82,456.39,334.91,439.67,352.37ZM436.15,334.9c5.3-11.3,3.3-26.01-5.76-35.31l-90.31-90.32-45.05,44.85,87.84,87.61c3.59,3.69,7.1,6.83,11.88,8.82C410.69,357.17,428.82,350.52,436.15,334.9Z",
  "M280.66,438.04h-64.91s.01-122.94.01-122.94l33.54-33.45,86.35,86.39-55,.1L280.66,438.04ZM267.63,425.09v-69.98s36.78-.02,36.78-.02l-55.07-55.09-20.54,20.33v104.79S267.63,425.09,267.63,425.09Z"
];

export function Mark({ size = 34, color = "var(--navy)", title }: { size?: number; color?: string; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="212 132 290 310" fill={color} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      {MARK.map((d) => <path key={d.slice(0, 12)} d={d} />)}
    </svg>
  );
}

export function Logo({ tone = "light", size = "md" }: { tone?: "light" | "dark"; size?: "md" | "lg" }) {
  return (
    <span className={`logo logo--${tone} logo--${size}`}>
      <Mark size={size === "lg" ? 64 : 36} color={tone === "dark" ? "var(--cream)" : "var(--navy)"} />
      <span className="logo__text">
        <span className="logo__word">PRESSURE<span className="logo__pt">POINT</span></span>
        <span className="logo__sub">PROCUREMENT</span>
      </span>
    </span>
  );
}
