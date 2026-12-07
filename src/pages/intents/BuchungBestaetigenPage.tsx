/**
 * Buchung bestätigen oder absagen — 3-Schritt-Wizard.
 * Steps: 1) Offene Anfrage wählen → 2) Details prüfen → 3) Bestätigen oder absagen (Prüfen).
 * Reads: buchungen (nur Status „angefragt“), raeume (Name über die Referenz).
 * Writes: buchungen (buchungsstatus, via flow.submit / flow.actions; Undo über flow.undo).
 * Composes: IntentWizardShell, EntitySelectStep, StepNav, SummaryStep, SuccessStep, StatusBadge.
 */
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { StatusBadge } from '@/components/blocks/StatusBadge';
import { fieldText, fieldDate, fieldLookup, fieldNumber } from '@/lib/journey';
import { useBuchungBestaetigenFlow } from '@/lib/journey/flows/BuchungBestaetigen';
import { tx } from '@/i18n';

function formatMoment(iso: string | null): string {
  if (!iso) return '—';
  try {
    return format(parseISO(iso), 'dd.MM.yyyy HH:mm');
  } catch {
    return iso;
  }
}

export default function BuchungBestaetigenPage() {
  const [step, setStep] = useState(1);
  const flow = useBuchungBestaetigenFlow({
    steps: { buchungen: 1, buchungsstatus: 2 },
    where: {
      buchungen: r => fieldLookup(r, 'buchungsstatus')?.key === 'angefragt',
    },
    items: {
      buchungen: (r, ctx) => ({
        id: r.id,
        title: `${fieldText(r, 'vorname')} ${fieldText(r, 'nachname')}`.trim(),
        subtitle: tx`${ctx.ref('raum') ?? ''} · ${formatMoment(fieldDate(r, 'beginn'))} – ${formatMoment(fieldDate(r, 'ende'))}`,
      }),
    },
  });

  const pick = flow.pick('buchungen');
  const selectedId = pick.selectedId;
  const record = selectedId ? flow.picks.buchungen.recordOf(selectedId) : undefined;

  const price = record ? fieldNumber(record, 'mietpreis') : null;
  const status = record ? fieldLookup(record, 'buchungsstatus') : null;
  const payment = record ? fieldLookup(record, 'zahlungsstatus') : null;

  const rows: Array<{ label: string; value: string }> = record
    ? [
        { label: tx('Raum'), value: flow.picks.buchungen.refLabel(record, 'raum') ?? '—' },
        { label: tx('Beginn'), value: formatMoment(fieldDate(record, 'beginn')) },
        { label: tx('Ende'), value: formatMoment(fieldDate(record, 'ende')) },
        { label: tx('Verein'), value: fieldText(record, 'verein') || '—' },
        { label: tx('Anlass'), value: fieldText(record, 'anlass') || '—' },
        {
          label: tx('Mietpreis'),
          value: price === null ? '—' : new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(price),
        },
        { label: tx('Zahlungsstatus'), value: payment?.label ?? '—' },
      ]
    : [];

  return (
    <IntentWizardShell
      title={tx('Buchung bestätigen oder absagen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Eine angefragte Buchung prüfen und bestätigen oder absagen.'),
        needs: [tx('Eine offene Buchungsanfrage')],
      }}
    >
      <WizardStep label={tx('Anfrage')} description={tx('Wähle die Buchungsanfrage, die du prüfen möchtest.')}>
        <EntitySelectStep
          {...flow.picks.buchungen.select}
          {...pick}
          avatar="initials"
          searchPlaceholder={tx('Name suchen …')}
          emptyText={tx('Es gibt aktuell keine offenen Buchungsanfragen.')}
        />
      </WizardStep>

      <WizardStep label={tx('Details')} description={tx('Prüfe Zeitraum, Anlass und Preis der Anfrage.')}>
        {record ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl border border-border bg-card p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="min-w-0 truncate text-base font-semibold text-foreground">
                  {`${fieldText(record, 'vorname')} ${fieldText(record, 'nachname')}`.trim()}
                </h3>
                <StatusBadge statusKey={status?.key} label={status?.label} />
              </div>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
                {rows.map(r => (
                  <div key={r.label} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{r.label}</dt>
                    <dd className="break-words text-sm text-foreground">{r.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <StepNav
              onBack={() => setStep(1)}
              onNext={() => flow.validateStep(2)}
              nextStepLabel={tx('Prüfen')}
            />
          </div>
        ) : (
          <StepNav onBack={() => setStep(1)} nextDisabled>
            {tx('Dieser Schritt braucht die Auswahl aus Schritt 1.')}
          </StepNav>
        )}
      </WizardStep>

      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            variants={flow.actions}
            whatHappensNext={tx('Eine abgesagte Buchung gibt den Zeitraum im Raum wieder frei.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          actions={{ copy: false, print: false }}
          next={[{ label: tx('Zum Dashboard'), href: '#/' }]}
        />
      )}
    </IntentWizardShell>
  );
}
