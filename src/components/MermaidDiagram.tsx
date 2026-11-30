import { useEffect, useId, useState } from 'react';
import mermaid from 'mermaid';
import { Download, Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';

mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  theme: 'base',
  themeVariables: {
    darkMode: true,
    background: '#0D1420',
    primaryColor: '#0E2439',
    primaryTextColor: '#E2E8F0',
    primaryBorderColor: '#22D3EE',
    lineColor: '#38BDF8',
    secondaryColor: '#131D2E',
    tertiaryColor: '#0A101A',
    fontFamily: '"Plus Jakarta Sans", "Noto Sans Bengali", sans-serif',
  },
});

interface MermaidDiagramProps {
  chart: string;
}

function sanitizeSvgMarkup(rawSvg: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawSvg, 'image/svg+xml');
  doc.querySelectorAll('script').forEach((el) => el.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || (name === 'href' && attr.value.trim().toLowerCase().startsWith('javascript:'))) {
        el.removeAttribute(attr.name);
      }
    }
  });
  return doc.documentElement.outerHTML;
}

export function MermaidDiagram({ chart }: MermaidDiagramProps) {
  const uniqueId = useId().replace(/:/g, '');
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    let active = true;
    const renderChart = async () => {
      try {
        setError('');
        const { svg: rendered } = await mermaid.render(`mizan-diag-${uniqueId}`, chart.trim());
        if (active) {
          setSvg(sanitizeSvgMarkup(rendered));
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to render diagram.');
        }
      }
    };
    void renderChart();
    return () => {
      active = false;
    };
  }, [chart, uniqueId]);

  const handleDownloadSvg = () => {
    if (!svg) return;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mizan-diagram-${Date.now()}.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (error) {
    return (
      <div className="my-3 rounded-lg border border-slate-700/70 bg-[#070B12] p-3 text-xs">
        <p className="text-amber-300 mb-2">Visual diagram source (preview fallback):</p>
        <pre className="font-mono-tabular text-slate-300 overflow-x-auto whitespace-pre-wrap">
          {chart}
        </pre>
      </div>
    );
  }

  return (
    <>
      <div className="my-3 rounded-xl border border-cyan-500/25 bg-[#070B12] overflow-hidden">
        <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800/80 text-xs text-slate-400">
          <span>Interactive Visual Diagram</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleDownloadSvg}
              disabled={!svg}
              title="Download SVG"
              className="p-1.5 rounded-md hover:bg-slate-800 hover:text-cyan-300 transition-colors disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setExpanded(true);
              }}
              disabled={!svg}
              title="Expand diagram"
              className="p-1.5 rounded-md hover:bg-slate-800 hover:text-cyan-300 transition-colors disabled:opacity-40"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="p-3 overflow-x-auto mermaid-container">
          {svg ? (
            <div dangerouslySetInnerHTML={{ __html: svg }} />
          ) : (
            <div className="h-28 flex items-center justify-center text-xs text-slate-500">
              Rendering diagram...
            </div>
          )}
        </div>
      </div>

      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Expanded visual diagram"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-6"
        >
          <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-700/80 bg-[#0D1420] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
              <span className="text-sm font-medium text-slate-200">
                Mentor Diagram Inspector
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))))}
                  className="p-2 rounded-lg border border-slate-700/70 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono-tabular text-slate-400 w-12 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.2).toFixed(2))))}
                  className="p-2 rounded-lg border border-slate-700/70 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700/70 text-xs font-medium text-slate-200 hover:border-cyan-500/40 hover:text-cyan-300"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>SVG</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                  aria-label="Close diagram modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-8 bg-[#070B12] obsidian-scroll">
              <div
                className="mermaid-container origin-top-left transition-transform duration-150"
                style={{ transform: `scale(${zoom})` }}
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
