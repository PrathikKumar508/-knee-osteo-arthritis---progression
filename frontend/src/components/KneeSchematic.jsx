import { useState } from 'react';

const partData = {
  femur: { title: 'Distal Femur', desc: 'Subchondral bone remodeling, osteophyte formation, and femoral condyle flattening under altered mechanical load.' },
  cartilage: { title: 'Articular Cartilage', desc: 'Progressive proteoglycan and type II collagen loss reduces shock absorption and initiates surface fibrillation.' },
  'joint-space': { title: 'Medial Joint Space (JSW)', desc: 'Tibiofemoral joint space narrowing serves as the primary radiographic marker of structural KOA progression.' },
  tibia: { title: 'Proximal Tibia & Meniscus', desc: 'Meniscal extrusion and tibial plateau sclerosis increase focal compartment stress during weight-bearing.' },
};

const landmarks = [['femur', 'Femur'], ['cartilage', 'Cartilage'], ['joint-space', 'Joint Space'], ['tibia', 'Tibia']];

export default function KneeSchematic() {
  const [active, setActive] = useState('joint-space');
  const selectPart = (key) => { if (partData[key]) setActive(key); };
  const handleKey = (event, key) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectPart(key); }
  };
  const part = (key, label = partData[key].title) => ({
    className: `knee-part ${active === key ? 'is-active' : 'is-inactive'}`,
    tabIndex: 0, role: 'button', 'aria-label': label, 'aria-pressed': active === key,
    onMouseEnter: () => selectPart(key), onFocus: () => selectPart(key), onClick: () => selectPart(key), onKeyDown: (event) => handleKey(event, key),
  });

  return <div className="overflow-hidden rounded-[11px] border border-[#D9E1EA] bg-white">
    <div className="flex items-center justify-between gap-2 border-b border-[#e2e8f0] bg-wash px-4 py-3">
      <span className="eyebrow">Anatomical schematic</span>
      <span className="font-mono text-[10px] text-clinical-blue">Interactive · AP view</span>
    </div>
    <div className="bg-white px-3 py-3 sm:px-4 sm:py-4">
      <svg viewBox="0 0 420 310" className="block h-auto w-full" role="img" aria-label="Interactive vector schematic of the human knee joint">
        <defs>
          <linearGradient id="heroBoneFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#EEF3F8"/><stop offset="100%" stopColor="#F8FAFC"/></linearGradient>
          <linearGradient id="heroJswBand" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#DCEAF5" stopOpacity="0.15"/><stop offset="50%" stopColor="#DCEAF5" stopOpacity="0.75"/><stop offset="100%" stopColor="#DCEAF5" stopOpacity="0.15"/></linearGradient>
        </defs>
        <line x1="200" y1="12" x2="200" y2="298" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="3 4"/><line x1="24" y1="158" x2="396" y2="158" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="3 4"/>
        <path d="M254 196 C264 194 274 202 272 214 C270 225 264 234 263 248 L260 292 L245 292 L248 228 C248 214 247 200 254 196 Z" fill="#F5F8FB" stroke="#CBD5E1" strokeWidth="1.4" strokeLinejoin="round"/>
        <g {...part('femur')}>
          <path d="M164 16 C165 44 162 66 154 84 C144 102 126 116 128 134 C130 148 146 154 166 152 C180 151 190 141 200 141 C210 141 220 151 234 152 C254 154 270 148 272 134 C274 116 256 102 246 84 C238 66 235 44 236 16 Z" fill="url(#heroBoneFill)" stroke="#142D4E" strokeWidth="1.8" strokeLinejoin="round"/>
          <path d="M174 26 C174 62 164 94 148 124 M226 26 C226 62 236 94 252 124" fill="none" stroke="#CBD5E1" strokeWidth="1" strokeLinecap="round"/><path d="M162 96 C182 104 218 104 238 96" fill="none" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="2 3"/><path d="M180 76 C180 62 220 62 220 76 C220 92 210 106 200 106 C190 106 180 92 180 76 Z" fill="#FFFFFF" fillOpacity="0.6" stroke="#94A3B8" strokeWidth="1.1"/>
          <circle cx="240" cy="64" r="2.5" fill="#142D4E"/><line x1="242" y1="64" x2="294" y2="64" stroke="#94A3B8" strokeWidth="1"/><text x="300" y="68" fill="#142D4E" fontFamily="Inter, sans-serif" fontSize="11" fontWeight="600">Distal Femur</text>
        </g>
        <g {...part('cartilage')}>
          <path d="M131 139 C139 152 158 156 184 150 C190 148 194 144 197 143" fill="none" stroke="#1E7277" strokeWidth="4.5" strokeLinecap="round"/><path d="M203 143 C206 144 210 148 216 150 C242 156 261 152 269 139" fill="none" stroke="#1E7277" strokeWidth="4.5" strokeLinecap="round"/>
          <path d="M134 170 C152 172 174 172 192 171" fill="none" stroke="#1E7277" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.75"/><path d="M208 171 C226 172 248 172 266 170" fill="none" stroke="#1E7277" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.75"/>
          <circle cx="266" cy="144" r="2.5" fill="#1E7277"/><line x1="268" y1="144" x2="294" y2="144" stroke="#94A3B8" strokeWidth="1"/><text x="300" y="148" fill="#1E7277" fontFamily="Inter, sans-serif" fontSize="11" fontWeight="600">Cartilage</text>
        </g>
        <g {...part('joint-space', 'Medial Joint Space')}>
          <rect x="128" y="151" width="66" height="17" rx="2" fill={active === 'joint-space' ? '#DCECEF' : '#EFF5F7'} fillOpacity={active === 'joint-space' ? '0.65' : '0.45'} stroke="#9AB8BD" strokeWidth="0.8" strokeDasharray="3 2"/><line x1="128" y1="151" x2="194" y2="151" stroke="#9AB8BD" strokeWidth="0.8"/><line x1="128" y1="168" x2="194" y2="168" stroke="#9AB8BD" strokeWidth="0.8"/><line x1="116" y1="151" x2="116" y2="168" stroke="#9AB8BD" strokeWidth="1.1"/><line x1="111" y1="151" x2="121" y2="151" stroke="#9AB8BD" strokeWidth="1"/><line x1="111" y1="168" x2="121" y2="168" stroke="#9AB8BD" strokeWidth="1"/><line x1="88" y1="159" x2="111" y2="159" stroke="#A9C0C4" strokeWidth="0.8"/><text x="20" y="163" fill="#142D4E" fontFamily="Inter, sans-serif" fontSize="11" fontWeight="700">Joint Space</text>
        </g>
        <g {...part('tibia', 'Proximal Tibia and Meniscus')}>
          <path d="M131 159 L174 166 L166 170 L132 168 Z M269 159 L226 166 L234 170 L268 168 Z" fill="#DCEAF5" stroke="#3B6185" strokeWidth="1.2" strokeLinejoin="round"/><path d="M128 175 C136 172 174 173 194 173 L200 168 L206 173 C226 173 264 172 272 175 C276 186 258 198 248 216 C242 232 240 264 240 294 L160 294 C160 264 158 232 152 216 C142 198 124 186 128 175 Z" fill="url(#heroBoneFill)" stroke="#142D4E" strokeWidth="1.8" strokeLinejoin="round"/><path d="M168 204 C172 236 172 264 172 286 M232 204 C228 236 228 264 228 286" fill="none" stroke="#CBD5E1" strokeWidth="1" strokeLinecap="round"/>
          <circle cx="246" cy="224" r="2.5" fill="#142D4E"/><line x1="248" y1="224" x2="294" y2="224" stroke="#94A3B8" strokeWidth="1"/><text x="300" y="228" fill="#142D4E" fontFamily="Inter, sans-serif" fontSize="11" fontWeight="600">Proximal Tibia</text>
        </g>
      </svg>
    </div>
    <div className="border-t border-[#D9E1EA] bg-wash px-4 py-4">
      <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4">{landmarks.map(([key, label]) => <button key={key} type="button" onClick={() => selectPart(key)} onFocus={() => selectPart(key)} aria-pressed={active === key} className={`min-h-9 min-w-0 whitespace-nowrap rounded-[7px] border px-2.5 py-1.5 text-xs transition-colors duration-150 ${active === key ? 'border-[#0D7377] bg-[#E8F3F2] text-primary' : 'border-[#DCE3EA] bg-white text-ink hover:border-[#7FB6B8] hover:bg-[#F8FBFC]'}`}>{label}</button>)}</div>
      <div className="mt-3 rounded-[10px] border border-[#D6E0E8] bg-white p-4"><span className="font-display text-sm font-semibold text-primary">{partData[active].title}</span><p className="mt-1 text-xs leading-5 text-muted">{partData[active].desc}</p></div>
    </div>
  </div>;
}
