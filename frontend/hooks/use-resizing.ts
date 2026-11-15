import { useEffect, useRef, useState } from "react";

// Cât timp sidebar-ul se deschide / se închide, lățimea zonei unui grafic se schimbă la fiecare cadru,
// iar redesenarea graficului la fiecare cadru face pagina greoaie.
// Hook-ul spune când lățimea „se mișcă”: în acest timp ascundem graficul și arătăm „Se încarcă...”;
// după 150 ms fără schimbări (tranziția s-a terminat), graficul se desenează o singură dată, la lățimea finală.
//
// Folosire: const { ref, resizing } = useResizing();  <div ref={ref}>...</div>
// `watch`: o valoare care, când se schimbă, înseamnă că elementul urmărit a apărut sau a fost înlocuit.
export function useResizing(watch?: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const [resizing, setResizing] = useState(false);

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    let lastWidth = box.offsetWidth;
    let timer: number | undefined;
    const observer = new ResizeObserver(() => {
      if (box.offsetWidth === lastWidth) return; // doar înălțimea s-a schimbat (ex. graficul a apărut)
      lastWidth = box.offsetWidth;
      setResizing(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setResizing(false), 150);
    });
    observer.observe(box);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [watch]);

  return { ref, resizing };
}
