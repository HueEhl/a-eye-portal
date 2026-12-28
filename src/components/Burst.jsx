import { useEffect, useState } from 'react';

const DOTS = 12;
const DISTANCE = 56;

// A small burst of mint and sunshine dots, only for big moments (profile finished, payment marked paid,
// featured clinic approved). Place it inside a relatively positioned element and change `trigger`
// (a counter) to fire it. Hidden with reduced motion.
export default function Burst({ trigger }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!trigger) return;
    setActive(trigger);
    const timer = setTimeout(() => setActive(0), 700);
    return () => clearTimeout(timer);
  }, [trigger]);

  if (!active) return null;

  return (
    <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-10">
      {Array.from({ length: DOTS }, (_, i) => {
        const angle = (i / DOTS) * Math.PI * 2;
        const far = DISTANCE * (i % 2 === 0 ? 1 : 0.7);
        return (
          <span
            key={`${active}-${i}`}
            className={`aeye-burst-dot absolute -ml-1 -mt-1 size-2 rounded-full ${i % 3 === 0 ? 'bg-sunshine' : 'bg-mint'}`}
            style={{ '--x': `${Math.cos(angle) * far}px`, '--y': `${Math.sin(angle) * far}px` }}
          />
        );
      })}
    </span>
  );
}
