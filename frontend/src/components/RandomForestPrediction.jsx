import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Copy, Download, Info, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const RISK_BANDS = [{ label: 'Low', max: 25 }, { label: 'Moderate', max: 50 }, { label: 'High', max: 100 }];
const SENSITIVITY = {
  V00AGE: ['Age', 18, 100, 10],
  xrkl_baseline: ['KL grade', 0, 4, 1],
  joint_space_narrowing: ['JSN grade', 0, 3, 1],
  womac_stiffness: ['WOMAC stiffness', 0, 8, 1],
  womac_disability: ['WOMAC disability', 0, 68, 4],
};
const MAX_BATCH_POINTS = 25;
const initialValues = { V00AGE: '', P02SEX: null, xrkl_baseline: null, joint_space_narrowing: null, womac_stiffness: 0, womac_disability: 0 };
const presets = {
  'Early OA': { V00AGE: 55, P02SEX: 2, xrkl_baseline: 1, joint_space_narrowing: 0, womac_stiffness: 1, womac_disability: 4 },
  Moderate: { V00AGE: 64, P02SEX: 1, xrkl_baseline: 2, joint_space_narrowing: 1, womac_stiffness: 4, womac_disability: 20 },
  'Severe symptoms': { V00AGE: 72, P02SEX: 2, xrkl_baseline: 3, joint_space_narrowing: 2, womac_stiffness: 7, womac_disability: 51 },
};
const gradeDescriptions = {
  kl: { 0: 'No radiographic features.', 1: 'Doubtful narrowing or osteophyte.', 2: 'Definite osteophyte; possible narrowing.', 3: 'Multiple osteophytes and definite narrowing.', 4: 'Marked narrowing, sclerosis and deformity.' },
  jsn: { 0: 'No joint-space narrowing.', 1: 'Mild joint-space narrowing.', 2: 'Moderate joint-space narrowing.', 3: 'Severe joint-space narrowing.' },
};
const fieldHelp = {
  sex: 'Model variable P02SEX. OAI coding: 1 = Male and 2 = Female.',
  age: 'Model variable V00AGE. Age in years at baseline; the model was trained primarily on ages 45–79.',
  kl: 'Model variable xrkl_baseline. Kellgren–Lawrence grade, a 0–4 radiographic severity scale.',
  jsn: 'Model variable joint_space_narrowing. Joint-space narrowing grade 0–3, associated with cartilage loss.',
  stiffness: 'Model variable womac_stiffness. WOMAC stiffness is a patient-reported score from 0 to 8.',
  disability: 'Model variable womac_disability. WOMAC disability is a patient-reported score from 0 to 68.',
};

function TermHelp({ text }) { return <button type="button" className="prediction-term-help" title={text} data-tooltip={text} aria-label={`More information: ${text}`}>?</button>; }
function payloadFor(values) {
  if (values.V00AGE === '' || values.P02SEX === null || values.xrkl_baseline === null || values.joint_space_narrowing === null || values.womac_stiffness === '' || values.womac_disability === '') return null;
  return { V00AGE: Number(values.V00AGE), P02SEX: Number(values.P02SEX), xrkl_baseline: Number(values.xrkl_baseline), joint_space_narrowing: Number(values.joint_space_narrowing), womac_stiffness: Number(values.womac_stiffness), womac_disability: Number(values.womac_disability) };
}
function validation(values) {
  const p = payloadFor(values);
  if (!p) return 'Complete all six inputs before generating an estimate.';
  if (!Number.isFinite(p.V00AGE) || p.V00AGE < 18 || p.V00AGE > 100 || ![1, 2].includes(p.P02SEX) || ![0, 1, 2, 3, 4].includes(p.xrkl_baseline) || ![0, 1, 2, 3].includes(p.joint_space_narrowing) || p.womac_stiffness < 0 || p.womac_stiffness > 8 || p.womac_disability < 0 || p.womac_disability > 68) return 'One or more values is outside the allowed model input range.';
  return '';
}
function bandFor(probability) { return RISK_BANDS.find((band) => probability * 100 < band.max) || RISK_BANDS[RISK_BANDS.length - 1]; }

function FieldFrame({ id, label, variable, help, required = true, helper, error, children }) {
  return <div className="prediction-field">
    <label className="prediction-field-label" htmlFor={id}>{label}{required && <span className="required-marker" aria-label="Required">*</span>}{help && <TermHelp text={help}/>}</label>
    {children}
    {helper && <span id={`${id}-helper`} className="prediction-helper">{helper}</span>}
    {error && <span id={`${id}-error`} className="prediction-error">{error}</span>}
  </div>;
}

function Segmented({ id, label, variable, values, selected, onChange, description, error, help }) {
  const [hovered, setHovered] = useState(null);
  const active = hovered ?? selected;
  const onKeyDown = (event) => {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const current = selected === null ? 0 : Math.max(0, values.indexOf(selected));
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
    const next = values[(current + delta + values.length) % values.length];
    onChange(next);
    document.getElementById(`${id}-${next}`)?.focus();
  };
  return <FieldFrame id={id} label={label} variable={variable} help={help} error={error}>
    <div className={`prediction-segments ${error ? 'has-error' : ''}`} role="radiogroup" aria-label={label} aria-describedby={`${id}-helper ${id}-error`} onKeyDown={onKeyDown}>
      {values.map((value) => <label key={value} id={`${id}-${value}`} className={`prediction-segment ${selected === value ? 'is-selected' : ''}`} onMouseEnter={() => setHovered(value)} onMouseLeave={() => setHovered(null)}>
        <input type="radio" name={id} value={value} checked={selected === value} onChange={() => onChange(value)} />
        <span>{value}</span>
      </label>)}
    </div>
    {description && active !== null && <span className="prediction-grade-description" aria-live="polite">{description[active]}</span>}
  </FieldFrame>;
}

function SliderField({ id, label, variable, value, max, onChange, hint, help }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => {
    if (draft === '') { setDraft(value); return; }
    const next = Math.min(max, Math.max(0, Math.round(Number(draft))));
    onChange(Number.isFinite(next) ? next : value);
    setDraft(Number.isFinite(next) ? next : value);
  };
  const pct = `${((Number(value) || 0) / max) * 100}%`;
  return <div className="prediction-field prediction-womac">
    <label className="prediction-field-label" htmlFor={`${id}-number`}>{label}<span className="required-marker" aria-hidden="true">*</span><TermHelp text={help}/></label>
    <div className="prediction-slider-track-wrap">
      <div className="prediction-slider-row">
        <div className="prediction-range-control"><input aria-label={label} style={{ '--pct': pct }} type="range" min="0" max={max} step="1" value={value === '' ? 0 : value} onChange={(event) => onChange(Number(event.target.value))} /><div className="prediction-range-endpoints" aria-hidden="true"><span>0</span><span>{max}</span></div></div>
        <div className="prediction-number-wrap"><input id={`${id}-number`} aria-label={`${label} exact value`} type="number" min="0" max={max} step="1" value={draft} onChange={(event) => setDraft(event.target.value === '' ? '' : event.target.value)} onBlur={commit} onKeyDown={(event) => event.key === 'Enter' && commit()} /></div>
      </div>
    </div>
    {hint && <span className="prediction-helper">{hint}</span>}
  </div>;
}

function PolishedBaselineForm({ values, setValue, submit, reset, applyPreset, activePreset, formError, error, loading, ageInvalid, ageOutsideTraining, unusualCombination }) {
  const [attempted, setAttempted] = useState(false);
  const [flash, setFlash] = useState(false);
  const complete = [values.P02SEX, values.V00AGE, values.xrkl_baseline, values.joint_space_narrowing, values.womac_stiffness, values.womac_disability].filter((value) => value !== '' && value !== null).length;
  const missing = [['P02SEX', 'sex'], ['V00AGE', 'age'], ['xrkl_baseline', 'KL grade'], ['joint_space_narrowing', 'JSN']].filter(([key]) => values[key] === '' || values[key] === null).map(([, label]) => label);
  const preset = (name) => { applyPreset(name); setFlash(true); window.setTimeout(() => setFlash(false), 600); };
  const submitForm = (event) => { setAttempted(true); submit(event); };
  const radioError = (key) => attempted && (values[key] === null || values[key] === '') ? 'Select a value' : undefined;
  return <form className={`panel prediction-form prediction-polished-form ${flash ? 'is-flashing' : ''}`} onSubmit={submitForm} noValidate>
    <div className="prediction-form-header"><div><h2 className="font-display text-xl font-semibold text-primary">Baseline inputs</h2></div><button type="button" onClick={reset} className="prediction-secondary"><RotateCcw size={14}/> Reset</button></div>
    <div className="prediction-presets-top"><p className="prediction-section-heading">Try an example</p><div className="prediction-chip-row">{Object.keys(presets).map((name) => <button type="button" key={name} onClick={() => preset(name)} className={`prediction-secondary prediction-preset ${activePreset === name ? 'is-active' : ''}`}><span>{name}</span></button>)}</div></div>
    <div className="prediction-sections">
      <section><h3 className="prediction-section-heading">Demographics</h3><div className="prediction-section-grid"><Segmented id="sex" label="Sex" variable="P02SEX · 1 = Male, 2 = Female" help={fieldHelp.sex} values={['Male', 'Female']} selected={values.P02SEX === 1 ? 'Male' : values.P02SEX === 2 ? 'Female' : null} onChange={(value) => setValue('P02SEX', value === 'Male' ? 1 : 2)} error={radioError('P02SEX')}/><FieldFrame id="age" label="Age" variable="V00AGE · years" help={fieldHelp.age} error={ageInvalid && values.V00AGE !== '' ? 'Enter an age from 18 to 100.' : ageOutsideTraining ? '⚠ Outside the model training range (45–79)' : undefined}><div className="prediction-age-wrap"><input id="age" type="number" min="18" max="100" inputMode="numeric" value={values.V00AGE} onChange={(event) => setValue('V00AGE', event.target.value)} placeholder="e.g. 62" aria-invalid={ageInvalid && values.V00AGE !== ''}/><span>yrs</span></div></FieldFrame></div></section>
      <section><h3 className="prediction-section-heading">Radiographic</h3><div className="prediction-section-grid"><Segmented id="kl" label="Baseline KL grade" variable="xrkl_baseline · 0–4" help={fieldHelp.kl} values={[0, 1, 2, 3, 4]} selected={values.xrkl_baseline} onChange={(value) => setValue('xrkl_baseline', value)} description={gradeDescriptions.kl} error={radioError('xrkl_baseline')}/><Segmented id="jsn" label="Joint space narrowing" variable="joint_space_narrowing · 0–3" help={fieldHelp.jsn} values={[0, 1, 2, 3]} selected={values.joint_space_narrowing} onChange={(value) => setValue('joint_space_narrowing', value)} description={gradeDescriptions.jsn} error={radioError('joint_space_narrowing')}/></div></section>
      <section><h3 className="prediction-section-heading">Clinical Symptoms</h3><div className="prediction-section-grid"><SliderField id="stiffness" label="WOMAC stiffness" variable="womac_stiffness" help={fieldHelp.stiffness} value={values.womac_stiffness} max={8} onChange={(value) => setValue('womac_stiffness', value)}/><SliderField id="disability" label="WOMAC disability" variable="womac_disability" help={fieldHelp.disability} value={values.womac_disability} max={68} onChange={(value) => setValue('womac_disability', value)}/></div></section>
    </div>
    {unusualCombination && <p className="prediction-warning-box"><Info className="mr-2 inline" size={16}/>This KL/JSN combination is unusual in the reconstructed OAI records. Please verify the inputs; the estimate can still be submitted.</p>}
    <div className="prediction-submit-area"><div className="prediction-progress-label">{complete} of 6 fields complete</div><div className="prediction-progress"><span style={{ width: `${(complete / 6) * 100}%` }}/></div><button disabled={Boolean(formError) || loading} className="btn btn-primary prediction-submit-button">{loading ? 'Generating…' : 'Generate research estimate'} {!loading && <ArrowRight size={16}/>}</button>{attempted && formError && <p className="prediction-missing">Missing: {missing.join(', ') || 'valid values'}</p>}{error && <p className="prediction-form-error"><AlertTriangle size={15}/>{error}</p>}</div>
  </form>;
}

function sensitivityPoints(feature, baseline) {
  const [, min, max, step] = SENSITIVITY[feature];
  const values = feature === 'V00AGE' ? [45, 50, 55, 60, 65, 70, 75, 79] : Array.from({ length: Math.floor((max - min) / step) + 1 }, (_, index) => min + index * step);
  const current = Number(baseline[feature]);
  if (Number.isFinite(current) && current >= min && current <= max) values.push(current);
  return [...new Set(values)].sort((a, b) => a - b).slice(0, MAX_BATCH_POINTS);
}

function SensitivityTooltip({ active, payload, featureLabel }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return <div className="sensitivity-tooltip"><strong>{featureLabel}: {point.value}</strong><span>Progression probability: {(point.probability * 100).toFixed(1)}%</span></div>;
}

function SensitivityBarChart({ data, feature, loading, error }) {
  if (loading) return <div className="sensitivity-state"><span className="sensitivity-spinner"/>Updating sensitivity estimates…</div>;
  if (error) return <div className="sensitivity-state sensitivity-state-error"><AlertTriangle size={16}/>{error}</div>;
  if (!data.length) return <div className="sensitivity-state">Sensitivity results will appear after the submitted prediction is ready.</div>;
  const showLabels = data.length <= 10;
  const featureLabel = SENSITIVITY[feature][0];
  return <div className="sensitivity-chart-wrap"><div className="sensitivity-chart"><ResponsiveContainer width="100%" height={230}><BarChart data={data} margin={{ top: showLabels ? 22 : 8, right: 4, left: -12, bottom: 6 }} barCategoryGap="18%"><CartesianGrid vertical={false} stroke="#e4ecef"/><XAxis dataKey="value" tickLine={false} axisLine={{ stroke: '#cbd9df' }} tick={{ fill: '#607487', fontSize: 10 }} /><YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(value) => `${Math.round(value * 100)}%`} tickLine={false} axisLine={false} tick={{ fill: '#607487', fontSize: 10 }} /><Tooltip cursor={{ fill: 'rgba(30,114,119,.06)' }} content={<SensitivityTooltip featureLabel={featureLabel}/>} /><ReferenceLine y={0.5} stroke="#c56f4d" strokeDasharray="5 4" label={{ value: '50% threshold', position: 'insideTopRight', fill: '#946200', fontSize: 10 }} /><Bar dataKey="probability" radius={[4, 4, 0, 0]}>{data.map((point) => <Cell key={point.value} fill={point.isCurrent ? '#143556' : '#1e7277'} />)}{showLabels && <LabelList dataKey="probability" position="top" formatter={(value) => `${Math.round(value * 100)}%`} fill="#526277" fontSize={10}/>}</Bar></BarChart></ResponsiveContainer></div><p className="sensitivity-explanation">Shows how the model output changes when one input is varied while all other inputs remain fixed. This does not establish causation.</p></div>;
}

export default function RandomForestPrediction() {
  const [values, setValues] = useState(initialValues);
  const [result, setResult] = useState(null);
  const [submittedValues, setSubmittedValues] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [liveUpdate, setLiveUpdate] = useState(false);
  const [sensitivityFeature, setSensitivityFeature] = useState('V00AGE');
  const [sensitivity, setSensitivity] = useState([]);
  const [sensitivityLoading, setSensitivityLoading] = useState(false);
  const [sensitivityError, setSensitivityError] = useState('');
  const [scenarios, setScenarios] = useState(() => { try { return JSON.parse(localStorage.getItem('koaPredictionScenarios') || '[]'); } catch { return []; } });
  const api = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';
  const ageNumber = values.V00AGE === '' ? NaN : Number(values.V00AGE);
  const ageInvalid = !Number.isFinite(ageNumber) || ageNumber < 18 || ageNumber > 100;
  const ageOutsideTraining = Number.isFinite(ageNumber) && (ageNumber < 45 || ageNumber > 79);
  const formError = validation(values);
  const unusualCombination = values.xrkl_baseline !== null && values.joint_space_narrowing !== null && ((values.xrkl_baseline === 0 && values.joint_space_narrowing >= 2) || (values.xrkl_baseline >= 3 && values.joint_space_narrowing === 0));
  const inputChanged = Boolean(result && submittedValues && JSON.stringify(payloadFor(values)) !== JSON.stringify(submittedValues));
  const activePreset = Object.entries(presets).find(([, preset]) => JSON.stringify(preset) === JSON.stringify(values))?.[0];
  const submittedAgeOutsideTraining = Number.isFinite(Number(submittedValues?.V00AGE)) && (Number(submittedValues.V00AGE) < 45 || Number(submittedValues.V00AGE) > 79);
  const inputSummary = useMemo(() => submittedValues ? [['Age', `${submittedValues.V00AGE} years`], ['Sex', submittedValues.P02SEX === 1 ? 'Male' : 'Female'], ['Baseline KL grade', submittedValues.xrkl_baseline], ['JSN grade', submittedValues.joint_space_narrowing], ['WOMAC stiffness', `${submittedValues.womac_stiffness} / 8`], ['WOMAC disability', `${submittedValues.womac_disability} / 68`]] : [], [submittedValues]);

  const setValue = (key, value) => setValues((current) => ({ ...current, [key]: value }));
  const requestPrediction = async (payload) => { const response = await fetch(`${api}/api/predictions/random-forest`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); const data = await response.json(); if (!response.ok) throw new Error(data.detail || 'Prediction request failed.'); return data; };
  const submitPayload = async (payload, keepError = false) => { if (!keepError) setError(''); setLoading(true); try { const data = await requestPrediction(payload); setResult(data); setSubmittedValues(payload); return data; } catch (err) { setError(err.message); return null; } finally { setLoading(false); } };
  const submit = async (event) => { event.preventDefault(); setResult(null); setSensitivity([]); const message = validation(values); if (message) { setError(message); return; } await submitPayload(payloadFor(values)); };
  const reset = () => { setValues(initialValues); setResult(null); setSubmittedValues(null); setSensitivity([]); setSensitivityError(''); setError(''); setLiveUpdate(false); };
  const applyPreset = (name) => { setValues(presets[name]); setResult(null); setSubmittedValues(null); setSensitivity([]); setSensitivityError(''); setError(''); };

  useEffect(() => { if (!liveUpdate || validation(values)) return undefined; const timer = setTimeout(() => submitPayload(payloadFor(values), true), 300); return () => clearTimeout(timer); }, [liveUpdate, values]);

  useEffect(() => {
    if (!result || !submittedValues || !SENSITIVITY[sensitivityFeature]) { setSensitivity([]); setSensitivityError(''); setSensitivityLoading(false); return undefined; }
    const baseline = payloadFor(submittedValues);
    const points = sensitivityPoints(sensitivityFeature, baseline);
    const inputs = points.map((value) => ({ ...baseline, [sensitivityFeature]: value }));
    let cancelled = false;
    setSensitivityLoading(true);
    setSensitivityError('');
    fetch(`${api}/api/predictions/random-forest/batch`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ inputs }) })
      .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.detail || 'Sensitivity request failed.'); if (!Array.isArray(data) || data.length !== inputs.length) throw new Error('Sensitivity response did not match the submitted scenarios.'); return data; })
      .then((data) => { if (!cancelled) setSensitivity(data.map((item, index) => ({ value: inputs[index][sensitivityFeature], probability: item.probability, isCurrent: Number(inputs[index][sensitivityFeature]) === Number(baseline[sensitivityFeature]) }))); })
      .catch((err) => { if (!cancelled) { setSensitivity([]); setSensitivityError(err.message); } })
      .finally(() => { if (!cancelled) setSensitivityLoading(false); });
    return () => { cancelled = true; };
  }, [api, result, submittedValues, sensitivityFeature]);

  const saveScenario = () => { if (!result || !submittedValues) return; const next = [{ values: submittedValues, result }, ...scenarios].slice(0, 3); setScenarios(next); try { localStorage.setItem('koaPredictionScenarios', JSON.stringify(next)); } catch { /* storage is optional */ } };
  const removeScenario = (index) => { const next = scenarios.filter((_, itemIndex) => itemIndex !== index); setScenarios(next); try { localStorage.setItem('koaPredictionScenarios', JSON.stringify(next)); } catch { /* storage is optional */ } };
  const copyJson = async () => { try { await navigator.clipboard.writeText(JSON.stringify({ inputs: submittedValues, result }, null, 2)); } catch { setError('Copy is unavailable in this browser.'); } };
  const explain = () => { const message = `Please explain this KOA research prediction. Inputs: ${JSON.stringify(submittedValues)}. Result: ${JSON.stringify(result)}.`; window.location.href = `/assistant?message=${encodeURIComponent(message)}`; };
  const printSummary = () => window.print();
  const probability = result ? result.probability * 100 : 0;
  const band = result ? bandFor(result.probability) : null;

  return <>
    <section className="prediction-hero"><div className="wrap prediction-hero-inner"><div className="prediction-hero-copy"><div className="eyebrow">Research tool · Random Forest</div><h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-primary sm:text-5xl">48-month KOA progression prediction</h1><p className="mt-4 max-w-3xl text-lg leading-8 text-muted">Explore an evidence-informed estimate of KL-grade progression from baseline clinical, radiographic, and WOMAC measures.</p></div><div className="prediction-hero-meta" aria-label="Model summary"><div><span>Target</span><strong>KL-grade progression</strong></div><div><span>Horizon</span><strong>48 months</strong></div><div><span>Scope</span><strong>Research estimate</strong></div></div></div></section>
    <section className="prediction-workspace"><div className="wrap prediction-layout">
      <PolishedBaselineForm values={values} setValue={setValue} submit={submit} reset={reset} applyPreset={applyPreset} activePreset={activePreset} formError={formError} error={error} loading={loading} ageInvalid={ageInvalid} ageOutsideTraining={ageOutsideTraining} unusualCombination={unusualCombination}/>
      <div className="prediction-output">
        {result && inputChanged && <div className="prediction-stale-notice"><Info size={15}/> Inputs changed since this estimate. Generate again to update.</div>}
        {loading && <div className="panel prediction-skeleton" aria-label="Loading prediction"/>}
        {!loading && (result ? <div className="panel prediction-result" aria-live="polite"><div className="eyebrow">Model output</div>{submittedAgeOutsideTraining && <span className="prediction-badge">Extrapolation</span>}<p className="mt-3 text-sm text-muted">Model-estimated progression probability</p><div className="mt-1 flex items-end justify-between gap-4"><div className="prediction-number font-display text-5xl font-semibold text-teal">{probability.toFixed(1)}%</div><div className="text-right"><span className="prediction-band">{band.label}</span><p className="mt-1 font-semibold text-primary">{result.classification}</p></div></div><div className="mt-5"><div className="relative h-3 rounded-full bg-[#e6edf0]"><div className="prediction-risk-fill h-3 rounded-full bg-teal" style={{ width: `${Math.min(100, Math.max(0, probability))}%` }}/><div className="absolute -top-1 h-5 w-px bg-primary" style={{ left: `${result.threshold * 100}%` }}/></div><div className="mt-2 flex justify-between text-[10px] text-muted"><span>0%</span><span>50% threshold</span><span>100%</span></div></div><div className="mt-5 grid gap-3 text-sm text-muted"><div className="flex justify-between border-t border-line pt-3"><span>Prediction horizon</span><span className="font-semibold text-primary">{result.prediction_horizon_months} months</span></div><div className="flex justify-between border-t border-line pt-3"><span>Classification threshold</span><span className="font-mono text-primary">{(result.threshold * 100).toFixed(0)}%</span></div></div><div className="mt-5 border-t border-line pt-4 text-sm leading-6 text-muted"><p>Progression is defined as an increase of at least one Kellgren-Lawrence (KL) grade between baseline and the 48-month follow-up.</p><p className="mt-2">This model predicts KL-grade progression, not JSN progression.</p></div><div className="mt-4 rounded border border-[#dceaf5] bg-[#f8fbfd] p-3 text-sm leading-6 text-muted">This is an exploratory model estimate, not a clinically calibrated individual risk or medical diagnosis.</div><div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4"><button type="button" onClick={explain} className="prediction-secondary"><Sparkles size={14}/> Explain with AI Assistant</button><button type="button" onClick={printSummary} className="prediction-secondary"><Download size={14}/> Download summary</button><button type="button" onClick={copyJson} className="prediction-secondary"><Copy size={14}/> Copy as JSON</button><button type="button" onClick={saveScenario} className="prediction-secondary">Save scenario</button></div>{result.contributions?.length > 0 && <div className="mt-4 border-t border-line pt-4"><p className="text-sm font-semibold text-primary">Feature contributions</p>{[...result.contributions].sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).map((item) => <div key={item.feature} className="mt-2 flex items-center gap-2 text-xs"><span className="w-32 truncate text-muted">{item.feature}</span><span className={`h-2 rounded ${item.value >= 0 ? 'bg-[#c56f4d]' : 'bg-teal'}`} style={{ width: `${Math.min(100, Math.abs(item.value) * 100)}%` }}/></div>)}</div>}</div> : <div className="panel prediction-result prediction-awaiting"><div className="prediction-awaiting-icon" aria-hidden="true"><span/></div><div className="eyebrow">Output area</div><h2 className="mt-3 font-display text-xl font-semibold text-primary">Your estimate will appear here</h2><p className="mt-3 text-sm leading-7 text-muted">Complete the six baseline fields to generate a probability and compare it with the fixed 50% classification threshold.</p><div className="prediction-awaiting-note"><span>Research estimate</span><span>Not a diagnosis</span></div></div>)}
        {result && <div className="panel prediction-sensitivity"><div className="flex items-center justify-between gap-3"><div><div className="eyebrow">Sensitivity</div><p className="mt-1 text-xs text-muted">Other submitted inputs held fixed</p></div><label className="text-xs text-muted">Vary <select aria-label="Sensitivity variable" value={sensitivityFeature} onChange={(event) => setSensitivityFeature(event.target.value)} className="ml-2 rounded border border-line bg-white px-2 py-1 font-normal">{Object.entries(SENSITIVITY).map(([key, item]) => <option key={key} value={key}>{item[0]}</option>)}</select></label></div><SensitivityBarChart data={sensitivity} feature={sensitivityFeature} loading={sensitivityLoading} error={sensitivityError}/></div>}
        {scenarios.length > 0 && <div className="panel prediction-scenarios"><div className="flex items-center justify-between"><div className="eyebrow">Saved scenarios</div><span className="text-xs text-muted">Up to 3</span></div><div className="mt-3 grid gap-3 sm:grid-cols-3">{scenarios.map((scenario, index) => <div key={`${scenario.values.V00AGE}-${index}`} className="rounded border border-line p-3 text-sm"><div className="flex justify-between"><strong className="text-primary">Scenario {index + 1}</strong><button type="button" onClick={() => removeScenario(index)} aria-label={`Remove scenario ${index + 1}`} className="text-muted hover:text-primary"><Trash2 size={14}/></button></div><p className="mt-2 text-muted">{(scenario.result.probability * 100).toFixed(1)}% · {scenario.result.classification}</p><p className="mt-1 text-xs text-muted">Age {scenario.values.V00AGE}, KL {scenario.values.xrkl_baseline}, JSN {scenario.values.joint_space_narrowing}</p></div>)}</div></div>}
        <div className="prediction-disclaimer rounded-lg border border-[#dceaf5] bg-white p-5 text-sm leading-7 text-muted"><CheckCircle2 className="mr-2 inline text-teal" size={17}/> Exploratory research estimate only — not a medical diagnosis or treatment recommendation.</div>
      </div>
    </div></section>
  </>;
}
