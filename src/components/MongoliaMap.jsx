// Монгол Улсын интерактив газрын зураг: аймаг дээр дарахад тухайн аймгийн мэдээ рүү орно.
// mode="news"    — өнгө нь нийтлэгдсэн мэдээний тоогоор (их байх тусам тод) будагдана.
// mode="weather" — өнгө нь одоогийн температураар будагдаж, аймаг бүр дээр дүрс + градус гарна.
import { useState } from 'react';
import { MAP_VIEWBOX, AIMAG_SHAPES } from '../lib/mongoliaMap';
import { tempColor, fmtTemp, TEMP_LEGEND, AIMAG_CENTERS } from '../lib/aimagWeather';
import { weatherLabel } from '../api/external';
import { WeatherIcon } from './InfoWidgets';

const SHORT = { 'Баян-Өлгий': 'Б-Өлгий', 'Говь-Алтай': 'Г-Алтай' };

function shade(count, max) {
  if (!count) return 'var(--map-0)';
  const r = count / max;
  if (r > 0.66) return 'var(--map-3)';
  if (r > 0.33) return 'var(--map-2)';
  return 'var(--map-1)';
}

/**
 * @param {{
 *   counts: Record<string, number>,
 *   selected?: string,
 *   onSelect: (aimag: string) => void,
 *   compact?: boolean,
 *   mode?: 'news' | 'weather',
 *   weather?: Record<string, {temp:number, feels:number, wind:number, code:number}> | null,
 * }} props
 */
export default function MongoliaMap({ counts = {}, selected, onSelect, compact = false, mode = 'news', weather = null }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...Object.values(counts));
  const tip = hover ? AIMAG_SHAPES.find((a) => a.name === hover) : null;
  const [, , vw, vh] = MAP_VIEWBOX.split(' ').map(Number);
  const isWx = mode === 'weather';
  const wxOf = (name) => (isWx && weather ? weather[name] : null);

  const fill = (name) => {
    if (!isWx) return shade(counts[name] || 0, max);
    const w = wxOf(name);
    return w ? tempColor(w.temp) : 'var(--map-0)';
  };

  const ariaLabel = (name) => {
    const n = counts[name] || 0;
    const w = wxOf(name);
    return w ? `${name}: ${fmtTemp(w.temp)}, ${weatherLabel(w.code)}, ${n} мэдээ` : `${name}: ${n} мэдээ`;
  };

  const tipWx = tip ? wxOf(tip.name) : null;

  return (
    <div className={`mn-map ${compact ? 'compact' : ''} ${isWx ? 'is-weather' : ''}`}>
      <svg viewBox={MAP_VIEWBOX} role="group" aria-label="Монгол Улсын газрын зураг — аймгаа сонгоно уу">
        {AIMAG_SHAPES.map((a) => (
          <path
            key={a.name}
            d={a.d}
            className={`mn-aimag ${selected === a.name ? 'is-selected' : ''} ${hover === a.name ? 'is-hover' : ''}`}
            style={{ fill: fill(a.name) }}
            tabIndex={0}
            role="link"
            aria-label={ariaLabel(a.name)}
            onClick={() => onSelect(a.name)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(a.name))}
            onMouseEnter={() => setHover(a.name)}
            onMouseLeave={() => setHover((h) => (h === a.name ? null : h))}
            onFocus={() => setHover(a.name)}
            onBlur={() => setHover((h) => (h === a.name ? null : h))}
          />
        ))}

        {/* Мэдээний горим: аймгийн нэр */}
        {!compact && !isWx &&
          AIMAG_SHAPES.filter((a) => !a.small).map((a) => (
            <text key={a.name} x={a.x} y={a.y} className={`mn-label ${selected === a.name ? 'is-selected' : ''}`}>
              {SHORT[a.name] || a.name}
            </text>
          ))}

        {/* Цаг агаарын горим: дүрс + градус (+ нэр) */}
        {isWx &&
          AIMAG_SHAPES.filter((a) => !a.small).map((a) => {
            const w = wxOf(a.name);
            if (!w) return null;
            const sel = selected === a.name ? 'is-selected' : '';
            const iconSize = compact ? 26 : 20;
            return (
              <g key={a.name} className={`mn-wx ${sel}`} pointerEvents="none">
                <g transform={`translate(${a.x - iconSize / 2}, ${a.y - iconSize - (compact ? 6 : 10)})`} className="mn-wx-icon">
                  <WeatherIcon code={w.code} size={iconSize} />
                </g>
                <text x={a.x} y={a.y + (compact ? 6 : 2)} className={`mn-wx-temp ${sel}`}>{fmtTemp(w.temp)}</text>
                {!compact && <text x={a.x} y={a.y + 17} className={`mn-wx-name ${sel}`}>{SHORT[a.name] || a.name}</text>}
              </g>
            );
          })}

        {/* Нийслэл маш жижиг тул тусгай тэмдэглэгээ */}
        {(() => {
          const ub = AIMAG_SHAPES.find((a) => a.name === 'Улаанбаатар');
          return ub ? <circle cx={ub.x} cy={ub.y} r={compact ? 7 : 5} className="mn-capital" onClick={() => onSelect(ub.name)} /> : null;
        })()}
      </svg>

      {tip && (
        <div className="mn-tip" style={{ left: `${(tip.x / vw) * 100}%`, top: `${(tip.y / vh) * 100}%` }} aria-hidden="true">
          <strong>{tip.name}</strong>
          {tipWx && (
            <>
              <span className="mn-tip-wx">
                <WeatherIcon code={tipWx.code} size={14} /> {fmtTemp(tipWx.temp)} · {weatherLabel(tipWx.code)}
              </span>
              <span>Мэдрэгдэх {fmtTemp(tipWx.feels)} · салхи {Math.round(tipWx.wind)} м/с</span>
              <span>{AIMAG_CENTERS[tip.name]?.center}</span>
            </>
          )}
          <span>{counts[tip.name] || 0} мэдээ</span>
        </div>
      )}

      {isWx ? (
        <div className="mn-legend" aria-hidden="true">
          <span className="mn-legend-temp">
            −30° <i style={{ background: TEMP_LEGEND }} /> +30°
          </span>
          <span>Аймгийн төвийн одоогийн агаарын хэм</span>
        </div>
      ) : (
        <div className="mn-legend" aria-hidden="true">
          <span><i style={{ background: 'var(--map-0)' }} /> Мэдээгүй</span>
          <span><i style={{ background: 'var(--map-1)' }} /> Цөөн</span>
          <span><i style={{ background: 'var(--map-3)' }} /> Олон</span>
        </div>
      )}
    </div>
  );
}
