import { useMemo, useState } from 'react';
import { format, parseISO, addDays } from 'date-fns';
import { IconCalendarPlus, IconDeviceDesktop, IconInbox, IconCreditCard, IconDoor } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { flowActionFor } from '@/config/plan';
import type { EnrichedBuchungen } from '@/types/enriched';
import { extractRecordId } from '@/services/livingAppsService';
import { lookupKey } from '@/lib/formatters';
import { tx, appLabel, dateFnsLocale } from '@/i18n';
import { useClock, gruss, namen } from '@/lib/polish';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { Button } from '@/components/ui/button';
import { ResourceTimeline, type ResourceEvent, type ResourceGroup } from '@/components/widgets/ResourceTimeline';

type Filter = 'anstehend' | 'angefragt' | 'zahlung';

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { raeume } = data;
  const clock = useClock();
  const [filter, setFilter] = useState<Filter>('anstehend');

  // Bestätigen läuft über den Ablauf — nie direkt schreiben.
  const confirmAction = (b: EnrichedBuchungen) =>
    lookupKey(b.fields.buchungsstatus) === 'angefragt'
      ? flowActionFor('buchungen', 'buchungsstatus', b.record_id, 'bestaetigt')
      : null;

  const crud = useEntityCrud(data, {
    footer: (top) => {
      if (top.type !== 'buchungen') return undefined;
      const go = confirmAction(top.record as EnrichedBuchungen);
      return go ? { label: tx('Bestätigen'), onClick: () => { go(); } } : undefined;
    },
  });
  const enrichedBuchungen = crud.enriched.buchungen;

  const nowKey = format(clock, "yyyy-MM-dd'T'HH:mm");
  const raumName = (id: string | null) => raeume.find(r => r.record_id === id)?.fields.bezeichnung ?? '';

  // Abgesagte Buchungen ausblenden, nach Raum und Beginn sortieren
  const aktive = useMemo(() => enrichedBuchungen
    .filter(b => lookupKey(b.fields.buchungsstatus) !== 'abgesagt')
    .sort((a, b) => (a.raumName ?? '').localeCompare(b.raumName ?? '') || (a.fields.beginn ?? '').localeCompare(b.fields.beginn ?? '')),
  [enrichedBuchungen]);

  const angefragt = aktive.filter(b => lookupKey(b.fields.buchungsstatus) === 'angefragt');
  const anstehend = aktive.filter(b => lookupKey(b.fields.buchungsstatus) === 'bestaetigt' && (b.fields.ende ?? '') >= nowKey);
  const zahlung = aktive.filter(b => ['offen', 'fehlgeschlagen'].includes(lookupKey(b.fields.zahlungsstatus) ?? 'offen'));
  const failed = zahlung.filter(b => lookupKey(b.fields.zahlungsstatus) === 'fehlgeschlagen');

  const wer = (b: EnrichedBuchungen) => b.fields.verein || `${b.fields.vorname ?? ''} ${b.fields.nachname ?? ''}`.trim();
  const wann = (b: EnrichedBuchungen) => b.fields.beginn
    ? format(parseISO(b.fields.beginn), 'EEE dd.MM. HH:mm', { locale: dateFnsLocale() }) + (b.fields.ende ? '–' + format(parseISO(b.fields.ende), 'HH:mm') : '')
    : '';

  const shown = filter === 'angefragt' ? angefragt : filter === 'zahlung' ? zahlung : anstehend;
  const listTitle = filter === 'angefragt' ? tx('Neue Anfragen') : filter === 'zahlung' ? tx('Zahlung offen oder fehlgeschlagen') : tx('Anstehend bestätigt, je Raum');

  const items = shown.map(b => {
    const go = confirmAction(b);
    const z = lookupKey(b.fields.zahlungsstatus);
    return {
      id: b.record_id,
      title: wer(b),
      secondLine: (
        <>
          <span className="font-medium">{b.raumName}</span>
          <span className="text-muted-foreground"> · {wann(b)} · </span>
          <span className={z === 'fehlgeschlagen' ? 'font-medium text-destructive' : z === 'bezahlt' ? 'text-emerald-600' : 'text-amber-600'}>
            {b.fields.zahlungsstatus?.label ?? tx('Offen')}
          </span>
        </>
      ),
      action: go ? { label: tx('✓ Bestätigen'), onClick: go } : undefined,
    };
  });

  const groups: ResourceGroup[] = raeume.map(r => ({ key: r.record_id, label: r.fields.bezeichnung ?? r.record_id }));
  const events: ResourceEvent[] = aktive.filter(b => b.fields.beginn).map(b => ({
    id: `buchung:${b.record_id}`,
    start: b.fields.beginn!.slice(0, 16),
    end: b.fields.ende?.slice(0, 16),
    title: wer(b),
    subtitle: wann(b),
    tone: lookupKey(b.fields.buchungsstatus) === 'angefragt' ? 'warning' : 'success',
    group: extractRecordId(b.fields.raum) ?? '',
  }));

  const nextByRoom = (id: string) => aktive.find(b => extractRecordId(b.fields.raum) === id && lookupKey(b.fields.buchungsstatus) === 'bestaetigt' && (b.fields.ende ?? '') >= nowKey);

  const kontext = angefragt.length > 0
    ? tx`${namen(angefragt.map(wer))} ${angefragt.length === 1 ? 'wartet' : 'warten'} auf Bestätigung.`
    : anstehend.length > 0
      ? tx`Als Nächstes: ${wer(anstehend[0])} im Raum ${anstehend[0].raumName}, ${wann(anstehend[0])}.`
      : tx`Keine offenen Anfragen — alle Räume sind frei.`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{gruss(clock)}</h1>
          <p className="text-muted-foreground">{kontext}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <a href="#/ansicht/praesentation" target="_blank" rel="noreferrer"><IconDeviceDesktop size={16} className="shrink-0" />{tx('Raumanzeige')}</a>
          </Button>
          {crud.buchungen.canWrite && (
            <Button onClick={() => crud.buchungen.openCreate({})}><IconCalendarPlus size={16} className="shrink-0" />{tx('Neue Buchung')}</Button>
          )}
        </div>
      </div>

      <DashboardGrid
        variant="wide"
        kpis={
          <StatStrip>
            <StatStripItem title={tx('Neue Anfragen')} value={angefragt.length} icon={<IconInbox size={16} />}
              tone={angefragt.length > 0 ? 'warning' : 'default'}
              onClick={() => setFilter(f => f === 'angefragt' ? 'anstehend' : 'angefragt')} active={filter === 'angefragt'} />
            <StatStripItem title={tx('Zahlung offen')} value={zahlung.length} icon={<IconCreditCard size={16} />}
              tone={failed.length > 0 ? 'destructive' : 'default'}
              onClick={() => setFilter(f => f === 'zahlung' ? 'anstehend' : 'zahlung')} active={filter === 'zahlung'} />
            <StatStripItem title={tx('Anstehend bestätigt')} value={anstehend.length} icon={<IconDoor size={16} />}
              onClick={() => setFilter('anstehend')} active={filter === 'anstehend'} />
          </StatStrip>
        }
        primary={
          <ResourceTimeline
            axis="day"
            defaultRange="2weeks"
            groups={groups}
            events={events}
            locale={dateFnsLocale()}
            onEventClick={ev => {
              const rec = enrichedBuchungen.find(b => b.record_id === ev.id.split(':')[1]);
              if (rec) crud.buchungen.openDetail(rec);
            }}
            onEmptyClick={crud.buchungen.canWrite ? (date, group) => crud.buchungen.openCreate({ raum: group, beginn: format(date, "yyyy-MM-dd'T'09:00") }) : undefined}
            onRangeCreate={crud.buchungen.canWrite ? (start, end, group) => crud.buchungen.openCreate({
              raum: group, beginn: format(start, "yyyy-MM-dd'T'09:00"), ende: format(end, "yyyy-MM-dd'T'18:00"),
            }) : undefined}
          />
        }
        aside={
          <>
            <WorkList
              title={listTitle}
              items={items}
              max={6}
              onItemClick={id => { const r = enrichedBuchungen.find(b => b.record_id === id); if (r) crud.buchungen.openDetail(r); }}
              empty={{
                text: anstehend[0] ? tx`Nächste Buchung: ${wer(anstehend[0])}, ${wann(anstehend[0])}` : tx('Keine Buchungen in dieser Ansicht.'),
                action: crud.buchungen.canWrite ? { label: tx('Neue Buchung'), onClick: () => crud.buchungen.openCreate({}) } : undefined,
              }}
            />
            <section className="rounded-[27px] bg-card p-5 shadow-lg overflow-hidden">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{appLabel('raeume')}</h2>
              <ul className="mt-3 divide-y divide-border">
                {raeume.map(r => {
                  const n = nextByRoom(r.record_id);
                  return (
                    <li key={r.record_id}>
                      <button type="button" onClick={() => crud.raeume.openDetail(r)} className="flex w-full min-w-0 items-center justify-between gap-3 py-2.5 text-left">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{r.fields.bezeichnung}</span>
                          <span className="block truncate text-sm text-muted-foreground">
                            {n ? tx`Belegt ab ${wann(n)}` : tx('Keine anstehende Buchung')}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm text-muted-foreground">{r.fields.groesse_qm} m²</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </>
        }
      />
      {crud.surfaces}
    </div>
  );
}
