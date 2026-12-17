/* Spreadsheet driver.
   One table layout (the "Tasks" sheet), read and written in several file formats.
   The app hands in a plan and a few helpers; this file knows nothing about the page.

   Columns written:  WBS | Outline | Task | Duration (days) | Depends on | Start | Finish
   Columns read:     found by header name, so files exported from Microsoft Project,
                     ProjectLibre or a hand-made sheet also load (see ALIAS).
   Levels come from, in order: Outline stars (**, ***), an "Outline Level" number, the WBS code.
   Start and Finish are written for reference and ignored on import: the app recomputes them. */
const WBSIO = (() => {
  const HEAD = ['WBS', 'Outline', 'Task', 'Duration (days)', 'Depends on', 'Start', 'Finish'];
  const ALIAS = {
    wbs: ['wbs', 'wbs code', 'outline number'],
    outline: ['outline', 'stars', 'plantuml'],
    level: ['level', 'outline level'],
    name: ['task', 'task name', 'name', 'title', 'summary'],
    dur: ['duration (days)', 'duration', 'days', 'dur'],
    deps: ['depends on', 'after', 'predecessors', 'dependencies', 'depends'],
    id: ['id', '#'],
  };
  const str = v => String(v ?? '').trim();

  function columns(head) {
    const h = head.map(x => str(x).toLowerCase());
    const c = {};
    for (const k in ALIAS) c[k] = h.findIndex(v => ALIAS[k].includes(v));
    return c;
  }

  /* plan -> rows. h: {codes, start(id), finish(id)}; start/finish return a Date or '' */
  function toRows(plan, h) {
    const { of } = h.codes(plan.tasks);
    return [HEAD, ...plan.tasks.map(x => [
      of[x.id], '*'.repeat(x.lvl + 2), x.name,
      x.dur === '' ? '' : Number(x.dur),
      x.deps.map(d => of[d]).filter(Boolean).join(', '),
      h.start(x.id), h.finish(x.id),
    ])];
  }

  /* rows -> tasks. h: {uid, fixLevels, codes} */
  function fromRows(rows, h) {
    rows = rows.filter(r => r && r.some(c => str(c) !== ''));
    if (!rows.length) throw new Error('The sheet is empty.');
    const c = columns(rows[0]);
    if (c.name < 0) throw new Error('No “Task” column in the first row.');
    const preferRowId = c.deps >= 0 && /predecessor/i.test(str(rows[0][c.deps]));
    const byFileWbs = {}, byRowId = {};
    const t = rows.slice(1).map((r, i) => {
      const w = str(r[c.wbs]), o = str(r[c.outline]);
      let lvl = 0;
      if (c.outline >= 0 && /^[*+\-]+$/.test(o)) lvl = o.length - 2;
      else if (c.level >= 0 && str(r[c.level]) !== '') lvl = parseInt(r[c.level], 10) - 1; // 1-based in MS Project
      else if (w) lvl = w.split('.').length - 1;
      const d = c.dur < 0 ? '' : (str(r[c.dur]).match(/^\d+(\.\d+)?/)?.[0] ?? '');
      const x = { id: h.uid(), name: str(r[c.name]), lvl: Number.isFinite(lvl) ? lvl : 0,
        dur: d === '' ? '' : String(Math.round(+d)), deps: [], _d: c.deps < 0 ? '' : str(r[c.deps]) };
      if (w) byFileWbs[w] = x.id;
      byRowId[c.id >= 0 ? str(r[c.id]) : String(i + 1)] = x.id;
      return x;
    });
    if (!t.length) throw new Error('No task rows under the header.');
    h.fixLevels(t);
    const { byCode } = h.codes(t);
    const find = k => preferRowId ? (byRowId[k] || byFileWbs[k] || byCode[k]) : (byFileWbs[k] || byCode[k] || byRowId[k]);
    t.forEach(x => {
      // "1.2", "3", or MS Project style "3FS+2d" -> 3
      const ids = x._d.split(/[,;\s]+/).map(tok => tok.match(/^\d+(?:\.\d+)*/)?.[0]).filter(Boolean).map(find);
      x.deps = [...new Set(ids.filter(id => id && id !== x.id))];
      delete x._d;
    });
    return t;
  }

  /* ---- CSV ---- */
  const csv = {
    write(rows) {
      const cell = v => {
        if (v instanceof Date) v = ymd(v);
        v = String(v ?? '');
        return /[",\n\r;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      };
      return '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n'); // BOM so Excel reads UTF-8
    },
    read(text) {
      text = text.replace(/^﻿/, '');
      const first = text.split(/\r?\n/, 1)[0];
      const delim = [',', ';', '\t'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
      const rows = []; let r = [], c = '', q = false;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (q) { if (ch === '"') { if (text[i + 1] === '"') { c += '"'; i++ } else q = false } else c += ch }
        else if (ch === '"') q = true;
        else if (ch === delim) { r.push(c); c = '' }
        else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; r.push(c); rows.push(r); r = []; c = '' }
        else c += ch;
      }
      if (c !== '' || r.length) { r.push(c); rows.push(r) }
      return rows;
    },
  };

  /* ---- XLSX / XLS / ODS (SheetJS 0.20.3, bundled in js/vendor, loaded on first use) ---- */
  const SHEETJS = 'js/vendor/xlsx.full.min.js';
  let libP = null;
  function lib() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return libP ??= new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = SHEETJS;
      s.onload = () => ok(window.XLSX);
      s.onerror = () => { libP = null; no(new Error('Could not load the spreadsheet library (js/vendor/xlsx.full.min.js). Check that the app folder was copied in full.')) };
      document.head.appendChild(s);
    });
  }
  const xlsx = {
    async write(rows, project) {
      const X = await lib();
      const wb = X.utils.book_new();
      const ws = X.utils.aoa_to_sheet(rows, { cellDates: true, dateNF: 'yyyy-mm-dd' });
      ws['!cols'] = [{ wch: 8 }, { wch: 9 }, { wch: 40 }, { wch: 15 }, { wch: 14 }, { wch: 12 }, { wch: 12 }];
      X.utils.book_append_sheet(wb, ws, 'Tasks');
      const ps = X.utils.aoa_to_sheet([
        ['Project', project.name || ''],
        ['Start', project.start || ''],
        ['Skip weekends', project.work ? 'yes' : 'no'],
      ]);
      ps['!cols'] = [{ wch: 14 }, { wch: 30 }];
      X.utils.book_append_sheet(wb, ps, 'Project');
      return X.write(wb, { bookType: 'xlsx', type: 'array', cellDates: true });
    },
    async read(buf) {
      const X = await lib();
      const wb = X.read(buf, { type: 'array', cellDates: true });
      const name = wb.SheetNames.find(n => n.toLowerCase() === 'tasks') || wb.SheetNames[0];
      const rows = X.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' });
      let project = null;
      const pn = wb.SheetNames.find(n => n.toLowerCase() === 'project');
      if (pn) {
        project = {};
        for (const [k, v] of X.utils.sheet_to_json(wb.Sheets[pn], { header: 1, raw: false, defval: '' })) {
          const key = str(k).toLowerCase();
          if (key === 'project') project.name = str(v);
          if (key === 'start' && /^\d{4}-\d{2}-\d{2}/.test(str(v))) project.start = str(v).slice(0, 10);
          if (key === 'skip weekends') project.work = /^(y|yes|true|1)$/i.test(str(v));
        }
      }
      return { rows, project };
    },
  };

  function ymd(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* ---- Open a file of any supported type ---- */
  async function open(file, h) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (['xlsx', 'xlsm', 'xls', 'ods'].includes(ext)) {
      const { rows, project } = await xlsx.read(await file.arrayBuffer());
      return { tasks: fromRows(rows, h), project };
    }
    const text = await file.text();
    if (ext === 'csv' || ext === 'tsv') return { tasks: fromRows(csv.read(text), h), project: null };
    return { text }; // .puml, .wsd, .txt: handed back to the text importer
  }

  /* ---- Save a file: Claude artifact downloads, else a normal browser download ---- */
  let dlP = null;
  function downloads() {
    if (!window.claude?.use) return Promise.resolve(null);
    return dlP ??= Promise.race([
      window.claude.use('downloads').catch(() => null),
      new Promise(r => setTimeout(() => r(null), 4000)),
    ]);
  }
  downloads();
  async function save(filename, data) {
    const d = await downloads();
    if (d) {
      try { await d.save({ filename, data }); return 'saved' }
      catch (e) { if (e?.code === 'declined') return 'declined'; throw new Error(e?.message || 'Saving is not available here.') }
    }
    if (window.claude?.use) throw new Error('Saving files is not available in this view.');
    const url = URL.createObjectURL(new Blob([data]));
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return 'saved';
  }

  return { HEAD, toRows, fromRows, csv, xlsx, open, save, ymd };
})();
