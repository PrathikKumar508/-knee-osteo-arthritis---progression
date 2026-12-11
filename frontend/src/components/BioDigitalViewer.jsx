import { useEffect, useState } from 'react';

export const BIO_DIGITAL_URL = 'https://human.biodigital.com/viewer/?id=5FAa&ui-anatomy-descriptions=true&ui-anatomy-pronunciations=true&ui-anatomy-labels=true&ui-audio=true&ui-chapter-list=false&ui-fullscreen=true&ui-help=true&ui-info=true&ui-label-list=true&ui-layers=true&ui-loader=circle&ui-media-controls=full&ui-menu=true&ui-nav=true&ui-search=true&ui-tools=true&ui-tutorial=true&ui-undo=true&ui-whiteboard=true&initial.play=true&disable-scroll=false&load-rotate=10&uaid=LoQ0I&paid=o_39ada08a';

export default function BioDigitalViewer() {
  const [status, setStatus] = useState('loading');
  useEffect(() => { const timer = setTimeout(() => setStatus((s) => s === 'loading' ? 'timeout' : s), 12000); return () => clearTimeout(timer); }, []);
  return <div className="relative overflow-hidden rounded-lg border border-line bg-[#eef3f8] shadow-sm">
    {status !== 'loaded' && <div className="absolute inset-0 z-10 grid place-items-center bg-wash/95 p-6 text-center text-sm text-muted">{status === 'timeout' ? 'The BioDigital viewer did not respond in this browser. Check third-party iframe permissions or open the model directly in BioDigital Human.' : 'Loading the BioDigital anatomical viewer…'}</div>}
    <iframe title="BioDigital Human knee osteoarthritis model" src={BIO_DIGITAL_URL} className="relative z-0 h-[550px] w-full border-0 sm:h-[620px]" allow="autoplay; fullscreen; xr-spatial-tracking; accelerometer; gyroscope; picture-in-picture" allowFullScreen loading="eager" referrerPolicy="strict-origin-when-cross-origin" onLoad={() => setStatus('loaded')} onError={() => setStatus('error')} />
    <div className="border-t border-line bg-white px-4 py-3 text-xs text-muted">Interactive model supplied by BioDigital Human. Use the viewer’s own anatomy labels, layers, rotation, and zoom controls.</div>
  </div>;
}
