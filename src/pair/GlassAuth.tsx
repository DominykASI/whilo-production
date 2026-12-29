import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type PropsWithChildren, type ReactNode } from "react";

export function GlassAuthCard({ viewKey, title, subtitle, children, footer }: {
  viewKey: string;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <TiltStage>
      <style>{glassStyles}</style>
      <section className="vg-card" data-view={viewKey} aria-label={typeof title === "string" ? title : "Whilo"}>
        <GlassOptics />
        <div className="vg-viewport">
          <div className="vg-content" key={viewKey}>
            <header className="vg-head">
              <div className="vg-emblem"><span>Whilo</span></div>
              <h1 className="vg-title">{title}</h1>
              {subtitle ? <p className="vg-subtitle">{subtitle}</p> : null}
            </header>
            {children}
            {footer}
          </div>
        </div>
      </section>
    </TiltStage>
  );
}

export function GlassField({ label, htmlFor, icon, children, hint }: {
  label: string; htmlFor: string; icon: FieldIcon; children: ReactNode; hint?: string;
}) {
  const id = useId();
  return (
    <div className="vg-field">
      <label className="vg-label" htmlFor={htmlFor}>{label}</label>
      <span className="vg-input-wrap">
        <AuthIcon name={icon} />
        {children}
      </span>
      {hint ? <span id={id} className="vg-hint">{hint}</span> : null}
    </div>
  );
}

export function GlassSubmit({ children, disabled, busy }: { children: ReactNode; disabled?: boolean; busy?: boolean }) {
  return (
    <button type="submit" className="vg-submit" disabled={disabled || busy} aria-busy={busy}>
      <span>{busy ? "Aguarde…" : children}</span><AuthIcon name="arrow" />
    </button>
  );
}

export function GlassTextButton({ children, onClick, disabled, type = "button" }: {
  children: ReactNode; onClick?: () => void; disabled?: boolean; type?: "button" | "submit";
}) {
  return <button type={type} className="vg-text-button" onClick={onClick} disabled={disabled}>{children}</button>;
}

export function GlassStatus({ error, children }: { error?: boolean; children: ReactNode }) {
  return <p className="vg-status" role={error ? "alert" : "status"} data-error={error}>{children}</p>;
}

type FieldIcon = "mail" | "lock" | "person" | "key" | "arrow";

function AuthIcon({ name }: { name: FieldIcon }) {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{strokeIcons[name]}</svg>;
}

const strokeIcons = {
  mail: <><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4.5 7 6.4 5a1.8 1.8 0 0 0 2.2 0l6.4-5"/></>,
  lock: <><rect x="4.5" y="10" width="15" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/></>,
  person: <><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20v-1.3c0-3 3.4-5.4 7.5-5.4s7.5 2.4 7.5 5.4V20"/></>,
  key: <><circle cx="8" cy="15" r="4.5"/><path d="m11.2 11.8 8.3-8.3m-3.5 1 2.5 2.5m-5 1 1.8 1.8"/></>,
  arrow: <><path d="M4 12h15m-6-6 6 6-6 6"/></>,
} satisfies Record<FieldIcon, ReactNode>;

interface TiltStageProps extends PropsWithChildren {}

const poseProperties = ["--vg-pitch", "--vg-yaw", "--vg-light-x", "--vg-light-y", "--vg-light-pitch", "--vg-light-yaw"];

function TiltStage({ children }: TiltStageProps) {
  const ref = useRef<HTMLDivElement>(null);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const [enabled, setEnabled] = useState(false);

  useLayoutEffect(() => {
    const stage = ref.current!;
    const canFollow = window.matchMedia("(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)");
    setEnabled(canFollow.matches);
    if (!canFollow.matches) return;
    let frame = 0;
    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      lastPoint.current = null;
      for (const name of poseProperties) stage.style.removeProperty(name);
    }
    function draw() {
      frame = 0;
      const point = lastPoint.current;
      if (!point) return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const u = Math.max(0, Math.min(1, (point.x - rect.left) / rect.width));
      const v = Math.max(0, Math.min(1, (point.y - rect.top) / rect.height));
      const pitch = (.5 - v) * 18;
      const yaw = (u - .5) * 26;
      stage.style.setProperty("--vg-pitch", (pitch * 0.7).toFixed(2) + "deg");
      stage.style.setProperty("--vg-yaw", (yaw * 0.7).toFixed(2) + "deg");
      stage.style.setProperty("--vg-light-pitch", (pitch * 0.75).toFixed(2) + "deg");
      stage.style.setProperty("--vg-light-yaw", (yaw * 0.75).toFixed(2) + "deg");
      stage.style.setProperty("--vg-light-x", (27 + (u * 100 - 27) * 0.75).toFixed(1) + "%");
      stage.style.setProperty("--vg-light-y", (33 + (v * 100 - 33) * 0.75).toFixed(1) + "%");
    }
    function move(event: PointerEvent) {
      if (event.pointerType === "touch" || !canFollow.matches) { reset(); return; }
      lastPoint.current = { x: event.clientX, y: event.clientY };
      if (!frame) frame = requestAnimationFrame(draw);
    }
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerleave", reset);
    stage.addEventListener("pointercancel", reset);
    window.addEventListener("blur", reset);
    canFollow.addEventListener("change", reset);
    return () => {
      cancelAnimationFrame(frame);
      stage.removeEventListener("pointermove", move);
      stage.removeEventListener("pointerleave", reset);
      stage.removeEventListener("pointercancel", reset);
      window.removeEventListener("blur", reset);
      canFollow.removeEventListener("change", reset);
    };
  }, []);

  return <div ref={ref} className="vg-stage" data-tilt={enabled}>{children}</div>;
}

function lensPath(w: number, h: number, cut: number, inset = 1) {
  const x = w - inset, y = h - inset;
  const radius = Math.max(4, 25 - inset);
  const bevel = 7;
  const notch = cut + inset * (Math.SQRT2 - 1);
  return [
    `M ${notch + bevel} ${inset}`, `H ${x - radius}`, `Q ${x} ${inset} ${x} ${inset + radius}`,
    `V ${h - notch - bevel}`, `Q ${x} ${h - notch} ${x - bevel} ${h - notch + bevel}`,
    `L ${w - notch + bevel} ${y - bevel}`, `Q ${w - notch} ${y} ${w - notch - bevel} ${y}`,
    `H ${inset + radius}`, `Q ${inset} ${y} ${inset} ${y - radius}`,
    `V ${notch + bevel}`, `Q ${inset} ${notch} ${inset + bevel} ${notch - bevel}`,
    `L ${notch - bevel} ${inset + bevel}`, `Q ${notch} ${inset} ${notch + bevel} ${inset} Z`,
  ].join(" ");
}

const fragment = "M 17 2 H 47 Q 56 2 49 9 L 10 48 Q 2 56 2 46 V 18 Q 2 2 17 2 Z";

function GlassOptics() {
  const ref = useRef<HTMLDivElement>(null);
  const id = "vg-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [[width, height], setSize] = useState([450, 540]);
  useLayoutEffect(() => {
    const element = ref.current!;
    const measure = () => {
      const w = element.clientWidth, h = element.clientHeight;
      setSize((previous) => (previous[0] === w && previous[1] === h ? previous : [w, h]));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const cut = Math.min(69, width * 0.155);
  const perimeter = lensPath(width, height, cut);
  const bevel = Math.min(14, width * 0.029);
  const innerEdge = lensPath(width, height, cut, bevel);
  const lensEdge = perimeter + " " + innerEdge;
  return (
    <div className="vg-optics" ref={ref} aria-hidden="true" style={{ "--vg-shard-size": (cut - 6) + "px" } as CSSProperties}>
      <svg className="vg-defs" width="0" height="0" focusable="false">
        <defs>
          <clipPath id={id + "-shape"}><path d={perimeter} /></clipPath>
          <clipPath id={id + "-core"}><path d={innerEdge} /></clipPath>
          <clipPath id={id + "-edge"}><path d={lensEdge} clipRule="evenodd" /></clipPath>
          <filter id={id + "-bend"} x="-12%" y="-12%" width="124%" height="124%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency=".011 .016" numOctaves="2" seed="7" result="surface" />
            <feDisplacementMap in="SourceGraphic" in2="surface" scale="46" xChannelSelector="R" yChannelSelector="G" />
          </filter>
          <linearGradient id={id + "-rim"} x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor="#e2f3ff" stopOpacity=".95" /><stop offset=".15" stopColor="#c1d6ee" stopOpacity=".64" />
            <stop offset=".37" stopColor="#8598b0" stopOpacity=".24" /><stop offset=".52" stopColor="#d4ebff" stopOpacity=".74" />
            <stop offset=".68" stopColor="#556984" stopOpacity=".14" /><stop offset=".87" stopColor="#abc7eb" stopOpacity=".65" />
            <stop offset="1" stopColor="#ddf0ff" stopOpacity=".95" />
          </linearGradient>
          <linearGradient id={id + "-gem"} x1=".08" y1="0" x2=".86" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor="#e1f2ff" stopOpacity=".42" /><stop offset=".17" stopColor="#b6d4f9" stopOpacity=".29" />
            <stop offset=".41" stopColor="#334e79" stopOpacity=".45" /><stop offset=".70" stopColor="#779bd1" stopOpacity=".22" />
            <stop offset=".84" stopColor="#d1e1f6" stopOpacity=".80" /><stop offset="1" stopColor="#d9eeff" stopOpacity=".36" />
          </linearGradient>
        </defs>
      </svg>
      <svg className="vg-back-rim" width="100%" height="100%" focusable="false">
        <path d={perimeter} fill="none" stroke="#091831" strokeWidth="3.2" />
        <path d={perimeter} fill="none" stroke={`url(#${id}-rim)`} strokeWidth="1" opacity=".65" />
      </svg>
      <div className="vg-shell" style={{ clipPath: `url(#${id}-core)` }} />
      <div className="vg-bent-light" style={{ clipPath: `url(#${id}-edge)`, backdropFilter: `url(#${id}-bend)` }} />
      <svg className="vg-glaze" width="100%" height="100%" focusable="false">
        <path d={perimeter} fill={`url(#${id}-gem)`} opacity=".21" />
        <path d={lensEdge} fillRule="evenodd" fill={`url(#${id}-gem)`} opacity=".48" />
        <path className="vg-bevel-glint" d={lensPath(width, height, cut, bevel * 0.34)} fill="none"
          stroke={`url(#${id}-rim)`} strokeWidth={bevel * 0.28} opacity=".48" />
      </svg>
      <div className="vg-face" style={{ clipPath: `url(#${id}-shape)` }}>
        <div className="vg-reflections" />
      </div>
      <div className="vg-refraction" style={{ clipPath: `url(#${id}-edge)` }} />
      <svg className="vg-rim" width="100%" height="100%" focusable="false">
        <path d={perimeter} fill="none" stroke={`url(#${id}-rim)`} strokeWidth="1.45" />
        <path d={innerEdge} fill="none" stroke={`url(#${id}-rim)`} strokeOpacity=".34" strokeWidth=".8" />
      </svg>
      {(["tl", "br"] as const).map((corner) => (
        <div key={corner} className={`vg-shard vg-shard--${corner}`}>
          <svg viewBox="0 0 56 56" focusable="false">
            <path d={fragment} fill={`url(#${id}-gem)`} stroke={`url(#${id}-rim)`} strokeWidth="1.25" />
            <path d="M 6 35 V 18 Q 6 6 18 6 H 34" fill="none" stroke="#e5f5ff" strokeOpacity=".37" strokeWidth=".75" />
          </svg>
        </div>
      ))}
      <div className="vg-ripple-mask" style={{ clipPath: `url(#${id}-shape)` }}><div className="vg-ripple" /></div>
    </div>
  );
}

const glassStyles = `
:where(.light, [data-theme="light"]) { --vg-color-scheme: light; }
:where(.dark, [data-theme="dark"]) { --vg-color-scheme: dark; }
.vg-stage { width: min(100%, 456px); min-width: 0; color-scheme: var(--vg-color-scheme, light dark); perspective: 920px; perspective-origin: center; }
.vg-card {
  --vg-pearl: light-dark(#162b47, #f3f6fc);
  --vg-silver-blue: light-dark(#354f78, #bdd0f2);
  --vg-muted: light-dark(#374c67, #c7d3e4);
  --vg-focus: light-dark(#174c8c, #d4e4ff);
  --vg-link: light-dark(#214570, #c3d9f6);
  --vg-link-hover: light-dark(#102f57, #e4f2ff);
  --vg-icon: light-dark(#425c79, #b9cadb);
  --vg-line: light-dark(#354f7261, #d8e9f935);
  position: relative; width: 100%;
  transform: rotateX(var(--vg-pitch, 0deg)) rotateY(var(--vg-yaw, 0deg));
  transform-style: preserve-3d;
  transition: transform 240ms cubic-bezier(.2,.72,.25,1);
  color: var(--vg-pearl);
  font: 400 14px/1.45 "Inter", "Segoe UI", system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
}
.vg-card, .vg-card *, .vg-card *::before, .vg-card *::after { box-sizing: border-box; }
:where(.vg-card) :where(button, input) { font: inherit; }
.vg-card button, .vg-card label, .vg-card input { -webkit-tap-highlight-color: transparent; }
.vg-card button { cursor: pointer; }
.vg-card button:disabled { cursor: wait; }
.vg-card ::selection { color: #101f37; background: #c8dafa; }
.vg-optics, .vg-back-rim, .vg-bent-light, .vg-shell, .vg-glaze, .vg-face, .vg-refraction, .vg-rim, .vg-ripple-mask { position: absolute; inset: 0; pointer-events: none; }
.vg-optics { transform-style: preserve-3d; }
.vg-back-rim { transform: translateZ(-9px); overflow: visible; }
.vg-back-rim path:first-child { stroke: light-dark(#7e93af, #091831); }
.vg-bevel-glint { filter: blur(1.4px); }
.vg-defs { position: absolute; }
.vg-shell {
  background:
    radial-gradient(ellipse at 51% 48%, light-dark(#edf5ffcc, #091830a8), transparent 79%),
    linear-gradient(125deg, light-dark(#d9e6f5bb, #233c6238), light-dark(#dce8f6c4, #10223c6e) 44%, light-dark(#c8d9edbb, #0b173068) 72%, light-dark(#f3f8ffae, #24395150));
  -webkit-backdrop-filter: blur(3.5px) saturate(119%);
  backdrop-filter: blur(3.5px) saturate(119%);
}
.vg-shell::after {
  content: ""; position: absolute; inset: 0; opacity: .016;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'%3E%3Cfilter id='a'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Cpath fill='white' opacity='.85' filter='url(%23a)' d='M0 0h120v120H0z'/%3E%3C/svg%3E");
}
.vg-face { overflow: hidden; }
.vg-reflections { position: absolute; inset: 0; opacity: var(--vg-glare-strength, 1); mask-image: radial-gradient(ellipse 55% 65% at 50% 49%, #0006 12%, #000a 61%, #000 99%); }
.vg-reflections::before, .vg-reflections::after { content: ""; position: absolute; inset: -27%; transition: transform 240ms cubic-bezier(.2,.72,.25,1); }
.vg-reflections::before {
  background:
    radial-gradient(ellipse 92% 113% at 3% -10%, transparent 55%, #789bc722 58%, #c4d9f447 61.2%, #edf6ff80 62.3%, #b7d6ff39 62.8%, #24364f28 63.8%, transparent 68%),
    linear-gradient(118deg, transparent 24%, #b5cbea21 30%, #e6f1ff3b 34.3%, #34507810 34.8%, transparent 42%);
  transform: translate(calc((50% - var(--vg-light-x, 27%)) * .41), calc((50% - var(--vg-light-y, 33%)) * .23)) rotate(calc(var(--vg-light-yaw, 0deg) * -.34));
}
.vg-reflections::after {
  background: radial-gradient(ellipse 94% 77% at 103% 110%, transparent 54%, #0b183b38 58.5%, #89aed53d 60.2%, #e2efff62 60.8%, #a3b8dc21 62.3%, transparent 65.5%);
  transform: translate(calc((var(--vg-light-x, 27%) - 50%) * .28), calc((var(--vg-light-y, 33%) - 50%) * .18)) rotate(calc(var(--vg-light-pitch, 0deg) * .45));
}
.vg-refraction {
  opacity: var(--vg-glare-strength, 1);
  background:
    radial-gradient(ellipse 47% 34% at var(--vg-light-x, 27%) var(--vg-light-y, 33%), #eef9ff99, #9fbde832 47%, transparent 100%),
    radial-gradient(ellipse 40% 29% at calc(100% - var(--vg-light-x, 27%)) calc(100% - var(--vg-light-y, 33%)), #c9ddfb4a, transparent),
    linear-gradient(125deg, #daeaff12, #12284e29 43%, #d8ecff14 83%, transparent);
}
.vg-shard { position: absolute; translate: 0 0 8px; width: var(--vg-shard-size); height: var(--vg-shard-size); filter: drop-shadow(0 3px 7px #050f1e70); }
.vg-shard svg { display: block; width: 100%; height: 100%; }
.vg-shard--tl { left: 0; top: 0; }
.vg-shard--br { right: 0; bottom: 0; }
.vg-shard--br svg { transform: rotate(180deg); }
.vg-ripple-mask { overflow: hidden; }
.vg-ripple { position: absolute; top: 50%; left: 50%; width: 40px; height: 40px; margin: -20px; border-radius: 50%; opacity: 0; background: radial-gradient(circle closest-side, transparent 60%, #9fc5f813 72%, #bbd5f444 83%, transparent 91%, #cce6ff43 95%, transparent); }
.vg-viewport { position: relative; isolation: isolate; transform: translateZ(.02px); }
.vg-content { padding: 33px 39px 32px; animation: vg-reveal 330ms cubic-bezier(.22,1,.36,1) both; }
.vg-content > * { animation: vg-reveal 330ms cubic-bezier(.22,1,.36,1) both; }
.vg-content > :nth-child(1) { animation-delay: 35ms; }
.vg-content > :nth-child(2) { animation-delay: 65ms; }
.vg-content > :nth-child(3) { animation-delay: 95ms; }
.vg-content > :nth-child(n+4) { animation-delay: 125ms; }
.vg-head { text-align: center; margin: 0 0 24px; }
.vg-emblem { display: inline-flex; align-items: center; justify-content: center; gap: 6px; color: light-dark(#2c4868, #ccddee); margin: 0 0 15px; font-size: 10px; font-weight: 600; letter-spacing: .27em; text-transform: uppercase; }
.vg-title { margin: 0; font: 400 clamp(40px, 6vw, 54px)/1.02 Georgia, "Times New Roman", serif; letter-spacing: -.036em; text-wrap: balance; }
.vg-title:focus { outline: none; }
.vg-subtitle { margin: 8px 0 0; color: var(--vg-muted); font-size: 13px; }
.vg-form { display: grid; gap: 14px; }
.vg-field { display: grid; min-width: 0; gap: 6px; }
.vg-label { color: var(--vg-pearl); font-size: 12px; font-weight: 550; }
.vg-hint { color: var(--vg-muted); font-size: 11px; line-height: 1.4; }
.vg-input-wrap {
  min-width: 0; display: flex; align-items: center; position: relative; color: var(--vg-icon);
  border: 1px solid var(--vg-line); border-top-color: light-dark(#6c83a185, #d8e9f839);
  border-radius: 10px;
  background: linear-gradient(168deg, #d7edff0b, #e0f2ff05), light-dark(#f4f8ff99, #07132670);
  box-shadow: inset 0 1px 3px #060d1738, 0 1px #d8edff07;
  transition: border-color 160ms, background-color 160ms, box-shadow 160ms;
}
.vg-input-wrap:focus-within { border-color: var(--vg-focus); background-color: light-dark(#f7fbffb8, #182c477a); box-shadow: 0 0 0 3px light-dark(#436ea52b, #afcef721); }
.vg-input-wrap > svg { flex: none; width: 16px; height: 16px; margin-left: 13px; }
.vg-input-wrap input {
  width: 100%; min-width: 0; height: 42px; border: 0; border-radius: inherit; outline: none;
  color: var(--vg-pearl); background: transparent; padding: 0 11px 0 10px; caret-color: var(--vg-silver-blue); font-size: 13px;
}
.vg-card input::placeholder { color: light-dark(#52637b, #afbdcd); opacity: 1; }
.vg-card input:-webkit-autofill { -webkit-text-fill-color: var(--vg-pearl); box-shadow: 0 0 0 60px light-dark(#edf4fd, #222c3b) inset; }
.vg-options { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 2px 8px; margin: -5px 0 -4px; font-size: 12px; }
.vg-check { min-height: 30px; display: inline-flex; align-items: center; gap: 8px; color: var(--vg-pearl); cursor: pointer; }
.vg-check input { flex-shrink: 0; appearance: none; width: 15px; height: 15px; margin: 0; border: 1px solid light-dark(#5e7490, #a4b6caa8); border-radius: 4px; background-color: light-dark(#f2f7ffbd, #192331); cursor: pointer; }
.vg-check input:checked { background: #b2c9e3 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='m3.8 8 2.6 2.6 5.8-5.8' fill='none' stroke='%23192d48' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / 14px; }
.vg-text-button { padding: 5px 0; border: none; border-radius: 2px; font-size: inherit; font-weight: 550; color: var(--vg-link); background: transparent; text-underline-offset: 3px; }
.vg-text-button:hover { color: var(--vg-link-hover); text-decoration: underline; }
.vg-submit {
  position: relative; display: flex; align-items: center; justify-content: center; gap: 10px;
  min-height: 45px; padding: 9px 18px; overflow: hidden; width: 100%;
  border: 1px solid light-dark(#28466a, #c8def7); border-radius: 11px;
  color: light-dark(#f1f6ff, #172941); font-weight: 650;
  background: linear-gradient(165deg, light-dark(#3e587d, #e2ebfa) 0, light-dark(#304a6e, #c5d5ed) 32%, light-dark(#1e3657, #99b1d6) 68%, light-dark(#344e71, #b9cce8) 100%);
  box-shadow: inset 0 1px 1px #dff1ffb0, inset 0 -2px 3px #61758f48, 0 3px 14px #9ab4d529, 0 6px 17px #060d1842;
  transition: transform 120ms ease-out, filter 150ms ease-out, box-shadow 180ms;
}
.vg-submit svg { width: 16px; height: 16px; transition: transform 180ms; }
.vg-submit::before { content: ""; position: absolute; pointer-events: none; inset: 0; background: linear-gradient(109deg, transparent 22%, #daefff43 45%, transparent 66%); transform: translateX(-80%); transition: transform 500ms ease-out; }
.vg-submit:hover::before { transform: translateX(80%); }
.vg-submit:hover svg { transform: translateX(2px); }
.vg-submit:active, .vg-text-button:active { transform: scale(.98); }
.vg-switch { text-align: center; color: var(--vg-muted); margin: 15px 0 0; font-size: 12px; }
.vg-card :is(button, input):focus-visible { outline: 2px solid var(--vg-focus); outline-offset: 3px; }
.vg-status { padding: 9px 12px; margin: 12px 0 0; border-left: 2px solid var(--vg-silver-blue); color: var(--vg-pearl); font-size: 12px; background: light-dark(#eff6ff66, #9ecbff09); }
.vg-status[data-error=true] { border-color: light-dark(#a34438, #ffa897); }
.vg-card[data-view] .vg-content { animation: vg-reveal 330ms cubic-bezier(.22,1,.36,1) both; }
@keyframes vg-reveal { from { opacity: 0; filter: blur(5px); transform: translateY(7px); } }
@media (max-width: 520px) {
  .vg-content { padding: 30px clamp(20px, 6.1vw, 30px) 27px; }
  .vg-input-wrap input { font-size: 16px; }
}
@media (hover: none) { .vg-card { transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .vg-card { transform: none; transition: none; }
  .vg-shard { translate: none; }
  .vg-back-rim { transform: none; }
  .vg-card *, .vg-card *::before, .vg-card *::after { animation: none !important; transition: none !important; }
}
@media (forced-colors: active) {
  .vg-card { transform: none; border: 1px solid CanvasText; background: Canvas; color: CanvasText; }
  .vg-optics { display: none; }
  .vg-card :is(.vg-input-wrap, .vg-submit) { border: 1px solid ButtonText; }
}
`;
