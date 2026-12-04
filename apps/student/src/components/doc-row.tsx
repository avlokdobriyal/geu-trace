/** A row that fetches an official PDF from the ERP and opens it in the phone's viewer. */
import { FileDown } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Row, T, haptic } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { openDocument, type DocKind } from '@/lib/erp/documents';
import { useErpData } from '@/lib/erp/store';

export function useDocuments() {
  const { mode } = useErpData();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const open = async (key: string, doc: DocKind) => {
    if (busy) return;
    if (mode !== 'erp') {
      setError('Documents come from your own ERP account. Log in with GEHU ERP to download them.');
      return;
    }
    setBusy(key);
    setError(null);
    try {
      await openDocument(doc);
      haptic.success();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };
  return { open, busy, error };
}

export function DocRow({ title, subtitle, value, busy, onPress }: {
  title: string; subtitle?: string; value?: string; busy?: boolean; onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Row icon={FileDown} title={title} subtitle={subtitle} onPress={busy ? undefined : onPress}
      right={busy ? <ActivityIndicator color={t.text} /> : value ? <T tabular style={{ fontWeight: '500' }}>{value}</T> : undefined} />
  );
}
