// ロゴの記号（brand/mark.svg と同じ図形）。色は CSS の --b1（濃）・--b2（中）・--b3（明）でライトとダークを切り替える
const MID = 'M498 400H1035A98 98 0 0 1 1133 498V800H891V900H793V1202A98.5 98.5 0 0 1 596 1202V498A98 98 0 0 0 498 400Z';
const D1 = 'M400 800V498A98 98 0 0 1 498 400A98 98 0 0 1 596 498V800Z';
const D2 = 'M793 1202V898A98 98 0 0 1 891 800A98 98 0 0 1 989 898V1300H694.5A98.5 98.5 0 0 0 793 1202Z';
const LT = 'M891 800H1429A98 98 0 0 1 1527 898V1400Q1530 1530 1600 1600H1060Q995 1530 989 1400V898A98 98 0 0 0 891 800Z';

export default function Mark({ size = 24, className = 'mark' }) {
  return (
    <svg className={className} width={size} height={size} viewBox="390 390 1220 1220" aria-hidden="true">
      <path fill="var(--b2)" d={MID} /><path fill="var(--b1)" d={D1} /><path fill="var(--b1)" d={D2} /><path fill="var(--b3)" d={LT} />
    </svg>
  );
}
