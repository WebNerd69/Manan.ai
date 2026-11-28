export function ForestBackground() {
  return (
    <>
      <svg className="forest-art" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
        <rect width="1440" height="900" fill="var(--sky)" />
        <g className="forest-stars" fill="var(--star)">
          <circle cx="1014" cy="111" r="2" /><circle cx="1200" cy="202" r="1.5" />
          <circle cx="928" cy="185" r="1.5" /><circle cx="1260" cy="102" r="1" />
        </g>
        <circle className="forest-moon" cx="1105" cy="133" r="25" fill="var(--moon)" />
        <path fill="var(--hill-1)" d="M0 545c180-67 272-62 423-9s237 43 365-15 251-46 377 10 177 48 275 3v366H0z" />
        <path fill="var(--hill-2)" d="M0 618c140-99 273-123 420-54s243 86 382 20 250-90 378-38 184 71 260 18v336H0z" />
        <path fill="var(--hill-3)" d="M0 681c177-71 278-65 431 2s262 82 407 16 257-70 384-25 152 73 218 43v183H0z" />
        <path fill="var(--hill-4)" d="M0 756c137-63 264-53 411 4s254 82 397 32 267-53 390-17 177 62 242 43v82H0z" />
      </svg>
      <div aria-hidden="true" className="forest-tree forest-tree-branching forest-tree-a" />
      <div aria-hidden="true" className="forest-tree forest-tree-cypress forest-tree-b" />
      <div aria-hidden="true" className="forest-tree forest-tree-branching forest-tree-c" />
      <div aria-hidden="true" className="forest-tree forest-tree-cypress forest-tree-d" />
      <div aria-hidden="true" className="forest-tree forest-tree-branching forest-tree-e" />
      <div aria-hidden="true" className="forest-tree forest-tree-cypress forest-tree-f" />
      <div aria-hidden="true" className="forest-tree forest-tree-branching forest-tree-g" />
    </>
  );
}
