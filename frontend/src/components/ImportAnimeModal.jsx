import React, { useState } from 'react';
import { Upload, X, FileJson } from 'lucide-react';

function parseList(raw) {
  const text = raw.trim();
  if (!text) throw new Error('Pegá una lista o seleccioná un archivo JSON');

  if (text.startsWith('[') || text.startsWith('{')) {
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed) ? parsed : parsed.animes;
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error('El JSON debe ser un array o tener la propiedad "animes"');
    }
    return list;
  }

  const list = text.split(/\r?\n/).filter((line) => line.trim()).map((line) => {
    const columns = line.split('\t').map((column) => column.trim());
    if (columns.length < 4) {
      throw new Error('Cada línea debe tener: nombre, tipo, estado, rating y capítulos separados por tabs');
    }

    if (/^\d+$/.test(columns[0])) columns.shift();

    const [nombre, tipo, estado, rating, capitulos] = columns;
    const stars = (rating || '').split('⭐').length - 1;

    return {
      nombre,
      tipo,
      estado,
      calificacion: stars > 0 ? stars : null,
      capitulos_vistos: capitulos ? Number(capitulos) : 0
    };
  });

  if (list.length === 0) throw new Error('No se encontraron animes en la lista');
  return list;
}

const ImportAnimeModal = ({ show, onClose, onImport }) => {
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);
  const [replaceExisting, setReplaceExisting] = useState(false);

  if (!show) return null;

  const reset = () => {
    setText('');
    setFileName('');
    setError('');
    setResult(null);
    setReplaceExisting(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const content = await file.text();
      setText(content);
      setFileName(file.name);
      setError('');
      setResult(null);
    } catch (err) {
      setError('No se pudo leer el archivo');
    }
  };

  const handleImport = async () => {
    setError('');
    setResult(null);
    setImporting(true);

    try {
      const list = parseList(text);
      const summary = await onImport(list, { replace: replaceExisting });
      setResult(summary);
      setReplaceExisting(false);
    } catch (err) {
      setError(err.message || 'No se pudo importar la lista');
    } finally {
      setImporting(false);
    }
  };

  const styles = {
    overlay: {
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: '1rem'
    },
    modal: {
      background: 'var(--surface)', borderRadius: '0.75rem', border: '1px solid var(--border)',
      padding: '1.5rem', width: '100%', maxWidth: '36rem', maxHeight: '90vh',
      overflowY: 'auto', boxShadow: 'var(--shadow-md)'
    },
    header: {
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      marginBottom: '1rem'
    },
    title: { color: 'var(--text-strong)', fontSize: '1.25rem', fontWeight: '700', margin: 0 },
    closeButton: {
      background: 'none', border: 'none', color: 'var(--text-muted)',
      cursor: 'pointer', display: 'flex', padding: '0.25rem'
    },
    label: {
      display: 'block', color: 'var(--text)', fontSize: '0.875rem',
      fontWeight: '600', marginBottom: '0.5rem'
    },
    textarea: {
      width: '100%', minHeight: '12rem', boxSizing: 'border-box',
      background: 'var(--sunken)', color: 'var(--text)', border: '1px solid var(--border)',
      borderRadius: '0.5rem', padding: '0.75rem', fontSize: '0.8rem',
      fontFamily: 'monospace', resize: 'vertical'
    },
    fileRow: {
      display: 'flex', alignItems: 'center', gap: '0.75rem',
      flexWrap: 'wrap', marginBottom: '1rem'
    },
    fileLabel: {
      display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
      background: 'var(--surface-2)', color: 'var(--text)', padding: '0.5rem 0.75rem',
      borderRadius: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: '500'
    },
    fileName: { color: 'var(--text-muted)', fontSize: '0.8rem' },
    hint: { color: 'var(--text-subtle)', fontSize: '0.78rem', lineHeight: '1.5', marginTop: '0.5rem' },
    replaceRow: {
      display: 'flex', alignItems: 'flex-start', gap: '0.5rem',
      marginTop: '0.9rem', padding: '0.75rem', background: 'var(--sunken)',
      border: '1px solid var(--danger-bg)', borderRadius: '0.5rem',
      color: 'var(--danger-text)', fontSize: '0.82rem', lineHeight: '1.5'
    },
    error: {
      background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)',
      padding: '0.75rem', borderRadius: '0.5rem', fontSize: '0.85rem', marginTop: '0.75rem'
    },
    success: {
      background: 'var(--success-bg)', border: '1px solid var(--success-border)', color: 'var(--success-text)',
      padding: '0.75rem', borderRadius: '0.5rem', fontSize: '0.85rem', marginTop: '0.75rem'
    },
    actions: { display: 'flex', gap: '0.75rem', marginTop: '1.25rem', flexWrap: 'wrap' },
    primary: {
      flex: 1, minWidth: '10rem', background: importing ? 'var(--border-strong)' : 'var(--primary)',
      color: 'var(--on-primary)', border: 'none', borderRadius: '0.5rem', padding: '0.75rem',
      fontWeight: '600', cursor: importing ? 'not-allowed' : 'pointer'
    },
    secondary: {
      flex: 1, minWidth: '8rem', background: 'transparent', color: 'var(--text-muted)',
      border: '1px solid var(--border)', borderRadius: '0.5rem', padding: '0.75rem',
      fontWeight: '500', cursor: 'pointer'
    }
  };

  return (
    <div style={styles.overlay} onClick={handleClose}>
      <div style={styles.modal} onClick={(event) => event.stopPropagation()}>
        <div style={styles.header}>
          <h2 style={styles.title}>Importar animes</h2>
          <button onClick={handleClose} style={styles.closeButton}><X size={20} /></button>
        </div>

        <div style={styles.fileRow}>
          <label style={styles.fileLabel}>
            <FileJson size={16} /> Elegir archivo JSON
            <input type="file" accept=".json,application/json" onChange={handleFile} style={{ display: 'none' }} />
          </label>
          {fileName && <span style={styles.fileName}>{fileName}</span>}
        </div>

        <label style={styles.label}>O pegá la lista acá</label>
        <textarea
          value={text}
          onChange={(event) => { setText(event.target.value); setError(''); setResult(null); }}
          style={styles.textarea}
          placeholder={'Podés pegar el JSON completo o líneas separadas por tabs:\n134\tmob psycho\tShonen\tAbandonado\t\t17'}
          spellCheck={false}
        />

        <p style={styles.hint}>
          Acepta el JSON de <code>imports/animes.json</code> o la lista original separada por tabs.
          Los animes que ya existen en tu cuenta se omiten automáticamente.
        </p>

        <label style={styles.replaceRow}>
          <input
            type="checkbox"
            checked={replaceExisting}
            onChange={(event) => setReplaceExisting(event.target.checked)}
            style={{ marginTop: '0.2rem' }}
          />
          <span>
            <strong>Reemplazar mi lista actual.</strong> Borra todos mis animes y horarios
            antes de importar. Usalo si querés empezar de cero; no se puede deshacer.
          </span>
        </label>

        {error && <div style={styles.error}>{error}</div>}
        {result && (
          <div style={styles.success}>
            Importados: {result.imported} · Portadas actualizadas: {result.updated || 0}
            {result.coversUpdated ? ` · Portadas corregidas: ${result.coversUpdated}` : ''}
            {result.deleted ? ` · Eliminados: ${result.deleted}` : ''} · Ya existían: {result.skipped} · Fallidos: {result.failed}
            {result.coversRemaining ? ` · Sin portada: ${result.coversRemaining}` : ''}
          </div>
        )}

        <div style={styles.actions}>
          <button onClick={handleClose} style={styles.secondary}>Cerrar</button>
          <button onClick={handleImport} disabled={importing || !text.trim()} style={styles.primary}>
            <Upload size={16} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
            {importing ? 'Importando...' : 'Importar lista'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ImportAnimeModal;