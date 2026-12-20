import { useMemo, useState, type ReactNode } from 'react';
import { Check, Copy, Download, FileCode2, Search } from 'lucide-react';
import {
  ANDROID_PROJECT_FILES,
  PROJECT_CATEGORIES,
  type AndroidProjectFile,
} from '../androidProject';

interface CodeExplorerProps {
  selectedPath: string;
  onSelectPath: (path: string) => void;
  onDownloadZip: () => void;
}

const KOTLIN_KEYWORDS = new Set([
  'package',
  'import',
  'class',
  'object',
  'interface',
  'enum',
  'data',
  'sealed',
  'fun',
  'val',
  'var',
  'private',
  'override',
  'return',
  'when',
  'if',
  'else',
  'for',
  'in',
  'while',
  'true',
  'false',
  'null',
  'is',
  'as',
  'this',
  'super',
  'suspend',
  'companion',
  'lateinit',
  'const',
  'Unit',
]);

function renderHighlightedLine(line: string, language: AndroidProjectFile['language']): ReactNode {
  const trimmed = line.trimStart();
  if (
    (language === 'kotlin' || language === 'gradle') &&
    (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*'))
  ) {
    return <span className="text-slate-500">{line}</span>;
  }
  if ((language === 'toml' || language === 'properties') && trimmed.startsWith('#')) {
    return <span className="text-slate-500">{line}</span>;
  }
  if (language === 'xml' && trimmed.startsWith('<!--')) {
    return <span className="text-slate-500">{line}</span>;
  }

  if (language === 'kotlin' || language === 'gradle') {
    const tokens = line.split(/(\s+|"[^"]*"|[(){}[\].,:=<>?!]+)/);
    return tokens.map((tok, i) => {
      if (!tok) return null;
      if (tok.startsWith('"') && tok.endsWith('"')) {
        return (
          <span key={i} className="text-emerald-300">
            {tok}
          </span>
        );
      }
      if (KOTLIN_KEYWORDS.has(tok)) {
        return (
          <span key={i} className="text-sky-400">
            {tok}
          </span>
        );
      }
      if (/^@[A-Z]\w*/.test(tok)) {
        return (
          <span key={i} className="text-amber-300">
            {tok}
          </span>
        );
      }
      if (/^\d+[Lf]?$/.test(tok)) {
        return (
          <span key={i} className="text-amber-200">
            {tok}
          </span>
        );
      }
      return <span key={i}>{tok}</span>;
    });
  }

  return line;
}

export function CodeExplorer({
  selectedPath,
  onSelectPath,
  onDownloadZip,
}: CodeExplorerProps) {
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ANDROID_PROJECT_FILES;
    return ANDROID_PROJECT_FILES.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.path.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q)
    );
  }, [query]);

  const activeFile = useMemo(() => {
    return (
      ANDROID_PROJECT_FILES.find((f) => f.path === selectedPath) ??
      ANDROID_PROJECT_FILES[0]
    );
  }, [selectedPath]);

  const lines = useMemo(() => activeFile.content.split('\n'), [activeFile.content]);

  const handleCopyFile = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">
            Full Android Project Code
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {ANDROID_PROJECT_FILES.length} files · Kotlin &amp; Jetpack Compose · Minimum Android 8.0 (API 26)
          </p>
        </div>
        <button
          type="button"
          onClick={onDownloadZip}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-[#233044] bg-[#17202E] px-4 py-2 text-sm font-medium text-sky-400 transition-colors hover:border-sky-400/60 hover:text-sky-300 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          Download all files (.zip)
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[290px_minmax(0,1fr)] items-stretch">
        {/* File Tree */}
        <aside className="flex flex-col rounded-2xl border border-[#233044] bg-[#111722] p-4">
          <label htmlFor="file-filter" className="sr-only">
            Filter project files
          </label>
          <div className="relative mb-4">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              id="file-filter"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter files…"
              className="w-full rounded-lg border border-[#233044] bg-[#0A0E14] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="max-h-[620px] space-y-5 overflow-y-auto pr-1">
            {filteredFiles.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm text-slate-400">No files match “{query}”.</p>
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="mt-2 text-xs font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  Clear filter
                </button>
              </div>
            ) : (
              PROJECT_CATEGORIES.map((category) => {
                const items = filteredFiles.filter((f) => f.category === category);
                if (items.length === 0) return null;
                return (
                  <div key={category}>
                    <h2 className="mb-1.5 px-2 text-xs font-semibold text-slate-500">
                      {category}
                    </h2>
                    <ul className="space-y-0.5">
                      {items.map((file) => {
                        const active = file.path === activeFile.path;
                        return (
                          <li key={file.path}>
                            <button
                              type="button"
                              onClick={() => onSelectPath(file.path)}
                              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                                active
                                  ? 'bg-sky-400/15 font-semibold text-sky-300'
                                  : 'text-slate-300 hover:bg-[#17202E] hover:text-slate-100'
                              }`}
                            >
                              <FileCode2
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  active ? 'text-sky-400' : 'text-slate-500'
                                }`}
                                aria-hidden="true"
                              />
                              <span className="truncate font-mono">{file.name}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Source Viewer */}
        <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#233044] bg-[#111722]">
          <div className="flex flex-col gap-3 border-b border-[#233044] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate font-mono text-sm font-semibold text-slate-100">
                  {activeFile.path}
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-400">{activeFile.summary}</p>
            </div>
            <button
              type="button"
              onClick={handleCopyFile}
              className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#233044] bg-[#17202E] px-3 py-1.5 text-xs font-medium text-sky-400 transition-colors hover:border-sky-400/60 hover:text-sky-300 cursor-pointer whitespace-nowrap shrink-0 sm:self-center"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy file
                </>
              )}
            </button>
          </div>

          <div className="overflow-auto bg-[#0B1018] p-4 max-h-[620px]">
            <pre className="font-mono text-xs leading-6 text-slate-200">
              <code>
                {lines.map((line, idx) => (
                  <div key={idx} className="table-row hover:bg-slate-800/30">
                    <span className="table-cell select-none pr-4 text-right text-slate-600 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="table-cell whitespace-pre">
                      {renderHighlightedLine(line, activeFile.language)}
                    </span>
                  </div>
                ))}
              </code>
            </pre>
          </div>
        </section>
      </div>
    </main>
  );
}
