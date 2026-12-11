import React, { useEffect, useRef, useState } from 'react';
import { animate } from 'framer-motion';

export default function SpotlightNavbar({ items = [], defaultActiveIndex = 0, onItemClick }) {
  const navRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(defaultActiveIndex);
  const [hoverX, setHoverX] = useState(null);
  const spotlightX = useRef(0);
  const ambienceX = useRef(0);

  useEffect(() => setActiveIndex(defaultActiveIndex), [defaultActiveIndex]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return undefined;
    const handleMouseMove = (event) => {
      const rect = nav.getBoundingClientRect();
      const x = event.clientX - rect.left;
      setHoverX(x);
      spotlightX.current = x;
      nav.style.setProperty('--spotlight-x', `${x}px`);
    };
    const handleMouseLeave = () => {
      setHoverX(null);
      const item = nav.querySelector(`[data-index="${activeIndex}"]`);
      if (!item) return;
      const rect = nav.getBoundingClientRect();
      const itemRect = item.getBoundingClientRect();
      const target = itemRect.left - rect.left + itemRect.width / 2;
      animate(spotlightX.current, target, { type: 'spring', stiffness: 200, damping: 20, onUpdate: (value) => { spotlightX.current = value; nav.style.setProperty('--spotlight-x', `${value}px`); } });
    };
    nav.addEventListener('mousemove', handleMouseMove);
    nav.addEventListener('mouseleave', handleMouseLeave);
    return () => { nav.removeEventListener('mousemove', handleMouseMove); nav.removeEventListener('mouseleave', handleMouseLeave); };
  }, [activeIndex]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const item = nav.querySelector(`[data-index="${activeIndex}"]`);
    if (!item) return;
    const rect = nav.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    const target = itemRect.left - rect.left + itemRect.width / 2;
    animate(ambienceX.current, target, { type: 'spring', stiffness: 200, damping: 20, onUpdate: (value) => { ambienceX.current = value; nav.style.setProperty('--ambience-x', `${value}px`); } });
  }, [activeIndex, items.length]);

  return <div className="relative flex justify-center pt-1">
    <nav ref={navRef} className="spotlight-nav spotlight-nav-bg glass-border spotlight-nav-shadow relative h-11 max-w-full overflow-hidden rounded-full transition-all duration-300" aria-label="Primary navigation">
      <ul className="relative z-10 flex h-full items-center gap-0 px-2">
        {items.map((item, index) => <li key={item.href} className="relative flex h-full items-center justify-center">
          <a href={item.href} data-index={index} onClick={(event) => { event.preventDefault(); setActiveIndex(index); onItemClick?.(item, index); }} className={`whitespace-nowrap rounded-full px-3 py-2 text-xs font-medium transition-colors duration-200 sm:px-4 sm:text-sm ${activeIndex === index ? 'text-primary' : 'text-muted hover:text-primary'} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/40`}>{item.label}</a>
        </li>)}
      </ul>
      <div className="pointer-events-none absolute inset-0 z-[1] transition-opacity duration-300" style={{ opacity: hoverX !== null ? 1 : 0, background: 'radial-gradient(120px circle at var(--spotlight-x) 100%, rgba(30,114,119,.16) 0%, transparent 50%)' }} />
      <div className="pointer-events-none absolute bottom-0 left-0 z-[2] h-[2px] w-full" style={{ background: 'radial-gradient(60px circle at var(--ambience-x) 0%, rgba(30,114,119,.95) 0%, transparent 100%)' }} />
    </nav>
  </div>;
}
