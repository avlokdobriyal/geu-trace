import * as WebBrowser from 'expo-web-browser';
import { ExternalLink, Wallet } from 'lucide-react-native';
import { View } from 'react-native';

import { DocRow, useDocuments } from '@/components/doc-row';
import { Receipt, SampleTag, SessionExpired } from '@/components/erp-ui';
import { Button, Card, Empty, ErrorText, List, Pill, Row, Screen, Section, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ERP_HOST } from '@/lib/erp/client';
import type { FeeHead } from '@/lib/erp/normalize';
import { useErpData } from '@/lib/erp/store';
import { daysUntil, inDays, longDay, sentence, shortDay } from '@/lib/format';
import { rupees } from '@/lib/money';

function groupBy(heads: FeeHead[]) {
  const out = new Map<string, FeeHead[]>();
  for (const h of heads) out.set(h.label || 'Fees', [...(out.get(h.label || 'Fees') ?? []), h]);
  return [...out.entries()];
}

export default function Fees() {
  const t = useTheme();
  const { snapshot: s, syncing, refresh, mode } = useErpData();
  const f = s.fees;
  const pay = () => WebBrowser.openBrowserAsync(`https://${ERP_HOST}/`).catch(() => undefined);
  const days = f?.dueDate ? daysUntil(f.dueDate) : null;
  const docs = useDocuments();

  return (
    <Screen title="Fees" subtitle={<SampleTag />} refreshing={syncing} onRefresh={() => refresh(true)}>
      <SessionExpired />
      {!f ? (
        <Card><Empty icon={Wallet} text="Fee details haven't been synced yet. Pull down to refresh." /></Card>
      ) : (
        <Card>
          <View style={{ gap: 4 }}>
            <T kind="label">{f.balance > 0 ? 'Balance due' : 'Balance'}</T>
            <T kind="display" tabular color={f.balance > 0 ? t.danger : t.success}>
              {f.balance > 0 ? rupees(f.balance) : 'All paid'}
            </T>
            {f.balance > 0 && f.dueDate && (
              <T color={days != null && days <= 7 ? t.danger : t.textSecondary}>
                Due by {longDay(f.dueDate)}, {days != null && days < 0 ? 'overdue' : inDays(days ?? 0)}
              </T>
            )}
            {f.fine > 0 && <T color={t.danger}>Includes a late fine of {rupees(f.fine)}</T>}
          </View>
          <View style={{ flexDirection: 'row', gap: Spacing.four }}>
            <View><T kind="caption">Total fee</T><T tabular style={{ fontWeight: '600' }}>{rupees(f.totalDue)}</T></View>
            <View><T kind="caption">Paid</T><T tabular style={{ fontWeight: '600' }}>{rupees(f.totalReceived)}</T></View>
            {f.scholarship > 0 && (
              <View><T kind="caption">Scholarship</T><T tabular style={{ fontWeight: '600' }} color={t.success}>{rupees(f.scholarship)}</T></View>
            )}
          </View>
          {f.balance > 0 && (
            <View style={{ gap: Spacing.two }}>
              <Button title="Pay on the ERP website" icon={ExternalLink} onPress={pay} disabled={mode === 'sample'} />
              <T kind="caption">
                {mode === 'sample' ? 'Sample data: there is nothing to pay.'
                  : 'Payment happens on student.gehu.ac.in. GEU Trace never takes payments or card details.'}
              </T>
            </View>
          )}
          <Receipt source="fees" />
        </Card>
      )}

      {f && f.heads.length > 0 && groupBy(f.heads).map(([label, heads]) => (
        <Section key={label} title={label}>
          <List>
            {heads.map((h, i) => (
              <Row key={i} title={h.head}
                subtitle={[
                  h.received > 0 ? `${rupees(h.received)} paid` : null,
                  h.scholarship > 0 ? `${rupees(h.scholarship)} scholarship` : null,
                ].filter(Boolean).join(' + ').concat(h.received > 0 || h.scholarship > 0 ? ` of ${rupees(h.due)}` : `${rupees(h.due)} charged`)}
                value={h.balance > 0 ? rupees(h.balance) : 'Paid'}
                valueColor={h.balance > 0 ? t.danger : t.success} />
            ))}
          </List>
        </Section>
      ))}

      {s.installments.map((plan, i) => plan.parts.length > 0 && (
        <Section key={`plan${i}`} title="Instalment plan">
          <T kind="small">{sentence(plan.plan)}{plan.semester ? `, semester ${plan.semester}` : ''}</T>
          <List>
            {plan.parts.map((x) => (
              <Row key={x.n} title={`Instalment ${x.n}`}
                subtitle={[x.date ? `Due ${shortDay(x.date)}` : null, x.scholarship > 0 ? `scholarship ${rupees(x.scholarship)}` : null]
                  .filter(Boolean).join(', ') || undefined}
                value={x.balance > 0 ? `${rupees(x.balance)} due` : 'Paid'}
                valueColor={x.balance > 0 ? t.danger : t.success} />
            ))}
          </List>
        </Section>
      ))}

      {s.receipts.length > 0 && (
        <Section title="Receipts">
          <T kind="small">Tap a receipt to download the official copy from the ERP.</T>
          <List>
            {s.receipts.map((r) => {
              const key = `r${r.bookId}-${r.receiptModeId}`;
              return (
                <DocRow key={key} title={r.remarks ? sentence(r.remarks) : `Receipt ${r.number}`}
                  subtitle={`${r.date ? shortDay(r.date) : 'Undated'}, receipt no ${r.number}`} value={rupees(r.amount)}
                  busy={docs.busy === key}
                  onPress={() => docs.open(key, { kind: 'receipt', bookId: r.bookId, receiptModeId: r.receiptModeId, number: r.number })} />
              );
            })}
          </List>
          <ErrorText error={docs.error} />
        </Section>
      )}

      {s.payments.length > 0 && (
        <Section title="Online payments">
          <T kind="small">Every attempt on the ERP&apos;s payment page, including ones that didn&apos;t go through.</T>
          <List>
            {s.payments.map((x) => (
              <Row key={x.id} title={`${rupees(x.amount)}, ${x.feeType.toLowerCase() || 'fee'}`}
                subtitle={`${x.date ? shortDay(x.date) : ''}${x.time ? ` ${x.time}` : ''}${x.reference ? `\nRef ${x.reference}` : ''}${x.reason ? `\n${x.reason}` : ''}`}
                numberOfLines={3}
                right={<Pill text={x.ok ? 'Paid' : sentence(x.status) || 'Pending'} color={x.ok ? t.success : t.muted} />} />
            ))}
          </List>
        </Section>
      )}
    </Screen>
  );
}
