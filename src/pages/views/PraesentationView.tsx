/**
 * src/pages/views/PraesentationView.tsx — „Raumanzeige“: je Raum Foto, Größe, Bestuhlung, Ausstattung,
 * passende Veranstaltungsarten und die nächsten belegten Zeiten (ohne Namen). Route #/ansicht/praesentation,
 * lädt alle 60 s neu, abgesagte Buchungen erscheinen nicht.
 */
import { format, parseISO, isSameDay } from 'date-fns';
import { useLiveRecords } from '@/hooks/useLiveRecords';
import { tx, dateFnsLocale } from '@/i18n';
import { useClock } from '@/lib/polish';
import { countOf } from '@/config/plan';
import { extractRecordId } from '@/services/livingAppsService';
import { lookupKey } from '@/lib/formatters';
import { RaumBuchenQr } from '@/components/widgets/JoinQr';

const BODY = { fontSize: 'clamp(1.25rem, 2.2vh, 2.25rem)' } as const;
const SMALL = { fontSize: 'clamp(1rem, 1.8vh, 1.75rem)' } as const;

export default function PraesentationView() {
  const raeume = useLiveRecords('raeume', { intervalMs: 60000 });
  const buchungen = useLiveRecords('buchungen', { intervalMs: 60000 });
  const clock = useClock();
  const nowKey = format(clock, "yyyy-MM-dd'T'HH:mm");
  const loc = { locale: dateFnsLocale() };

  const slot = (beginn: string, ende?: string) => {
    const b = parseISO(beginn);
    const e = ende ? parseISO(ende) : null;
    const day = format(b, 'EEE dd.MM.', loc);
    if (!e) return `${day} ${format(b, 'HH:mm')}`;
    return isSameDay(b, e) ? `${day} ${format(b, 'HH:mm')}–${format(e, 'HH:mm')}` : `${day} ${format(b, 'HH:mm')} – ${format(e, 'EEE dd.MM. HH:mm', loc)}`;
  };

  const live = !raeume.stale && !buchungen.stale;
  const noRows = raeume.records.length === 0;
  const failed = (raeume.error && noRows) ? raeume : (buchungen.error && buchungen.records.length === 0 ? buchungen : null);

  return (
    <main className="min-h-dvh bg-background p-8 text-foreground">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-semibold" style={{ fontSize: 'clamp(2rem, 4.5vh, 4.5rem)' }}>{tx('Raumanzeige')}</h1>
        <div className="flex items-center gap-6" style={BODY}>
          <span className="flex items-center gap-2">
            <span className={`inline-block h-3 w-3 rounded-full ${live ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            {live ? tx('Live') : tx('Pause')}
          </span>
          <span className="text-muted-foreground">{countOf('raeume', raeume.records.length, tx('Räume'))}</span>
        </div>
      </header>

      {failed && (
        <p role="alert" data-live-error className="mt-6 text-destructive" style={{ fontSize: 'clamp(1.5rem, 2.8vh, 3rem)' }}>
          {failed.unauthorized ? tx('Bitte melde dich an, um diese Ansicht zu sehen.') : tx('Die Daten konnten nicht geladen werden.')}
        </p>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2 2xl:grid-cols-3">
        {raeume.records.map(r => {
          const f = r.fields;
          const belegt = buchungen.records
            .filter(b => extractRecordId(b.fields.raum) === r.record_id
              && lookupKey(b.fields.buchungsstatus) !== 'abgesagt'
              && (b.fields.ende ?? b.fields.beginn ?? '') >= nowKey)
            .sort((a, b) => (a.fields.beginn ?? '').localeCompare(b.fields.beginn ?? ''))
            .slice(0, 4);
          return (
            <section key={r.record_id} className="overflow-hidden rounded-[27px] bg-card shadow-lg">
              {f.foto && <img src={f.foto} alt={f.bezeichnung ?? ''} className="h-[24vh] w-full object-cover" />}
              <div className="space-y-4 p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-semibold" style={{ fontSize: 'clamp(1.5rem, 2.8vh, 3rem)' }}>{f.bezeichnung}</h2>
                  <span className="text-muted-foreground" style={BODY}>{f.groesse_qm} m²{f.bestuhlung ? ` · ${f.bestuhlung.label}` : ''}</span>
                </div>
                {(f.ausstattung?.length ?? 0) > 0 && (
                  <p style={SMALL}><b>{tx('Ausstattung')}:</b> {f.ausstattung!.map(a => a.label).join(', ')}</p>
                )}
                {(f.veranstaltungsarten?.length ?? 0) > 0 && (
                  <p style={SMALL}><b>{tx('Geeignet für')}:</b> {f.veranstaltungsarten!.map(a => a.label).join(', ')}</p>
                )}
                <div>
                  <p className="font-semibold" style={SMALL}>{tx('Nächste belegte Zeiten')}</p>
                  {belegt.length === 0 ? (
                    <p className="text-emerald-600" style={SMALL}>{tx('Derzeit keine Belegung')}</p>
                  ) : (
                    <ul className="mt-1 space-y-1" style={SMALL}>
                      {belegt.map(b => <li key={b.record_id}>{b.fields.beginn ? slot(b.fields.beginn, b.fields.ende) : ''}</li>)}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <footer className="mt-8 flex flex-wrap items-center gap-6">
        <RaumBuchenQr size="20vh" />
        <p style={BODY}>{tx('Raum buchen: QR-Code scannen')}</p>
      </footer>
    </main>
  );
}
