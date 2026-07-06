import React, { useEffect, useState } from 'react';

export function SimpleBarChart({ data, title, platformPrint = false }) {
  if (!data || data.length === 0) {
    return <div className="bar-chart empty">No data available</div>;
  }

  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforePrint = () => setIsPrinting(true);
    const handleAfterPrint = () => setIsPrinting(false);

    // matchMedia('print') fires a change event in some browsers
    let mq = null;
    if (window.matchMedia) {
      mq = window.matchMedia('print');
      const mqHandler = (e) => setIsPrinting(!!e.matches);
      if (mq.addEventListener) mq.addEventListener('change', mqHandler);
      else if (mq.addListener) mq.addListener(mqHandler);

      // cleanup needs to remove the same handler reference
      return () => {
        if (mq.removeEventListener) mq.removeEventListener('change', mqHandler);
        else if (mq.removeListener) mq.removeListener(mqHandler);
      };
    }

    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, []);

  const max = Math.max(...data.map((d) => Number(d.total || 0)), 1);
  // determine layout: horizontal when printing on platform (for PDF)
  const isHorizontal = isPrinting && platformPrint;
  // increase spacing when printing so labels don't overlap in PDF
  const baseSpacing = isPrinting ? 200 : 50;
  let width = Math.max(300, data.length * baseSpacing);
  let height = 300;
  if (isHorizontal) {
    // horizontal PDF: make more vertical space per bar and ensure reasonable width
    const barHeightBase = 40;
    height = Math.max(200, data.length * barHeightBase + 80);
    width = Math.max(700, width);
  }

  // adapt label layout based on number and length of labels
  const maxLabelLength = Math.max(...data.map((d) => (d.label || '').length), 0);
  let rotateAngle = maxLabelLength > 15 || data.length > 8 ? -60 : -45;
  if (isPrinting && !platformPrint) rotateAngle = 0; // horizontal labels in print for non-platform views
  const bottomPadding = isPrinting ? (platformPrint ? 160 : 140) : rotateAngle === -60 ? 110 : 80;
  const leftPadding = isHorizontal ? 180 : 40;
  const padding = { top: 20, right: 20, bottom: bottomPadding, left: leftPadding };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const barWidth = chartWidth / data.length;
  const labelYOffset = isPrinting ? 40 : rotateAngle === -60 ? 30 : 20;
  const labelFontSize = isPrinting ? 12 : data.length > 12 || maxLabelLength > 25 ? 9 : data.length > 10 ? 10 : 12;
  const truncateLen = isPrinting && platformPrint ? Infinity : isPrinting ? 30 : 12;

  return (
    <div className="bar-chart-container">
      <h4>{title}</h4>
      <svg width={width} height={height} className="bar-chart">
        {isHorizontal ? (
          // Horizontal bar layout for platform PDF
          <>
            {/* Left axis line */}
            <line x1={padding.left} y1={padding.top} x2={padding.left} y2={height - padding.bottom} stroke="#ddd" strokeWidth="1" />

            {/* X-axis ticks and labels (numeric values) */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const x = padding.left + ratio * chartWidth;
              const value = Math.round(max * ratio);
              return (
                <g key={ratio}>
                  <line x1={x} y1={height - padding.bottom} x2={x} y2={height - padding.bottom + 5} stroke="#999" strokeWidth="1" />
                  <text x={x} y={height - padding.bottom + 20} textAnchor="middle" fontSize="12" fill="#666">{value}</text>
                </g>
              );
            })}

            {/* Bars */}
            {data.map((item, index) => {
              const value = Number(item.total || 0);
              const barHeight = Math.max(24, chartHeight / data.length - 8);
              const gap = 8;
              const y = padding.top + index * (barHeight + gap);
              const barLength = (value / max) * chartWidth;
              const fullLabel = String(item.label || '').replaceAll('_', ' ');

              return (
                <g key={index}>
                  <rect x={padding.left} y={y} width={barLength} height={barHeight} fill="#0f766e" opacity="0.8" />
                  <text x={padding.left - 10} y={y + barHeight / 2 + 4} textAnchor="end" fontSize={labelFontSize} fill="#333" className="bar-label">
                    <title>{fullLabel}</title>
                    {fullLabel}
                  </text>
                  {value > 0 && (
                    <text x={padding.left + barLength + 6} y={y + barHeight / 2 + 4} textAnchor="start" fontSize="12" fontWeight="bold" fill="#0f766e">
                      {value}
                    </text>
                  )}
                </g>
              );
            })}
          </>
        ) : (
          // Vertical bar layout (existing)
          <>
            {/* Y-axis */}
            <line x1={padding.left} y1={padding.top} x2={padding.left} y2={height - padding.bottom} stroke="#ddd" strokeWidth="1" />
          
            {/* X-axis */}
            <line x1={padding.left} y1={height - padding.bottom} x2={width - padding.right} y2={height - padding.bottom} stroke="#ddd" strokeWidth="1" />

            {/* Y-axis labels */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = padding.top + chartHeight - ratio * chartHeight;
              const value = Math.round(max * ratio);
              return (
                <g key={ratio}>
                  <line x1={padding.left - 5} y1={y} x2={padding.left} y2={y} stroke="#999" strokeWidth="1" />
                  <text x={padding.left - 10} y={y + 4} textAnchor="end" fontSize="12" fill="#666">
                    {value}
                  </text>
                </g>
              );
            })}

            {/* Bars */}
            {data.map((item, index) => {
              const x = padding.left + index * barWidth + barWidth / 2;
              const value = Number(item.total || 0);
              const barHeight = (value / max) * chartHeight;
              const y = height - padding.bottom - barHeight;

              return (
                <g key={index}>
                  <rect
                    x={x - barWidth / 2 + 5}
                    y={y}
                    width={barWidth - 10}
                    height={barHeight}
                    fill="#0f766e"
                    opacity="0.8"
                  />
                  {isPrinting && platformPrint ? (
                    // Platform-specific print mode: remove underscores and stack words vertically to avoid overlap
                    (() => {
                      const full = String(item.label || '').replaceAll('_', ' ');
                      const words = full.split(/\s+/).filter(Boolean);
                      // If still long, split into chunks of ~3 words
                      const lines = [];
                      if (words.join(' ').length <= 20) lines.push(words.join(' '));
                      else {
                        for (let i = 0; i < words.length; i += 3) {
                          lines.push(words.slice(i, i + 3).join(' '));
                        }
                      }
                      return (
                        <text
                          x={x}
                          y={height - padding.bottom + labelYOffset}
                          textAnchor="middle"
                          fontSize={labelFontSize}
                          fill="#333"
                          className="bar-label"
                        >
                          <title>{full}</title>
                          {lines.map((line, i) => (
                            <tspan key={i} x={x} dy={i === 0 ? '0' : '1.1em'}>
                              {line}
                            </tspan>
                          ))}
                        </text>
                      );
                    })()
                  ) : (
                    <text
                      transform={`translate(${x},${height - padding.bottom + labelYOffset}) rotate(${rotateAngle})`}
                      textAnchor={rotateAngle === 0 ? 'middle' : 'end'}
                      fontSize={labelFontSize}
                      fill="#333"
                      className="bar-label"
                    >
                      <title>{item.label}</title>
                      {item.label && item.label.length > truncateLen ? `${item.label.slice(0, truncateLen - 1)}…` : item.label}
                    </text>
                  )}
                  {value > 0 && (
                    <text
                      x={x}
                      y={y - 5}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="bold"
                      fill="#0f766e"
                    >
                      {value}
                    </text>
                  )}
                </g>
              );
            })}
          </>
        )}
      </svg>
    </div>
  );
}
