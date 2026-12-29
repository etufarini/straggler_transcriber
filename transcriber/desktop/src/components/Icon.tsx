/*
 * Icon.tsx
 * Decorative line icons inherit the label's foreground and interaction states.
 */
const paths = {
  system: 'M3 4h18v13H3z M12 17v4 M8 21h8',
  light:
    'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  dark: 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z',
  sidebar: 'M3 4h18v16H3z M9 4v16',
  plus: 'M4 12h16 M12 4v16',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
  transcripts: 'M7 3h13v15H7z M4 6v15h13 M10 7h7m-7 4h7m-7 4h4',
  star: 'm12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.6-4.5 6.4-.9z',
  edit: 'M4 16 16 4l4 4L8 20H4z M13 7l4 4',
  more: 'M5 11a1 1 0 1 0 0 2 1 1 0 1 0 0-2 M12 11a1 1 0 1 0 0 2 1 1 0 1 0 0-2 M19 11a1 1 0 1 0 0 2 1 1 0 1 0 0-2',
  settings:
    'M10 3h4l.6 2.4 2 .9 2.2-1.1 2 3.5-1.8 1.7v3.2l1.8 1.7-2 3.5-2.2-1.1-2 .9L14 21h-4l-.6-2.4-2-.9-2.2 1.1-2-3.5L5 13.6v-3.2L3.2 8.7l2-3.5 2.2 1.1 2-.9z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  folder: 'M2 6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2z M2 10h20',
  down: 'm5 9 7 7 7-7',
  check: 'm4 12 5 5L20 6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  play: 'M6 4v16l13-8z',
  stop: 'M5 5h14v14H5z',
  copy: 'M9 9h12v12H9z M15 6V3H3v12h3',
  back: 'M20 12H4m7-7-7 7 7 7',
  file: 'M5 3h9l5 5v13H5z M14 3v6h5M9 13h6m-6 4h6',
  save: 'M4 3h13l4 4v14H3V3z M8 3v6h8V3M8 21v-8h8v8',
};

// Size the glyph independently of the button's hit area.
export default function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
